import logging
import uuid

from sqlalchemy import delete, exists, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.chat.schemas import ConversationOut, MessageOut, SourceOut
from app.core import quotas
from app.core.errors import AppError, not_found
from app.models import Conversation, Document, Message, MessageSource
from app.providers.base import ProviderError
from app.providers.embeddings import EmbeddingProvider
from app.providers.llm import AnswerTooLong, LLMProvider, LLMResult
from app.rag import prompt, retrieval
from app.rag.citations import apply_citations

logger = logging.getLogger("nexus")

NEW_TITLE = "Nova conversa"
REFUSAL = "Não encontrei evidências suficientes nos seus documentos."
HISTORY = 4


def ai_unavailable() -> AppError:
    return AppError(
        503, "AI_UNAVAILABLE", "A IA está indisponível. Tente em instantes.", retry_after=30
    )


def owned(db: Session, user_id, conversation_id, lock=False) -> Conversation:
    query = select(Conversation).where(
        Conversation.id == conversation_id, Conversation.user_id == user_id
    )
    conversation = db.scalar(query.with_for_update() if lock else query)
    if conversation is None:
        raise not_found()
    return conversation


def conversation_out(conversation: Conversation) -> ConversationOut:
    return ConversationOut.model_validate(conversation, from_attributes=True)


def message_out(message: Message, sources: list[MessageSource]) -> MessageOut:
    out = []
    for s in sources:
        gone = s.excerpt is None
        out.append(SourceOut(
            position=s.position,
            deleted=gone,
            document_id=None if gone else s.document_id,
            document_name=s.document_name,
            page_number=s.page_number,
            excerpt=s.excerpt,
        ))
    return MessageOut(
        id=message.id,
        role=message.role,
        content=message.content,
        answerable=message.answerable,
        created_at=message.created_at,
        sources=out,
    )


def messages(db: Session, conversation_id) -> list[MessageOut]:
    rows = db.scalars(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at)
    ).all()
    sources: dict[uuid.UUID, list[MessageSource]] = {}
    for source in db.scalars(
        select(MessageSource)
        .where(MessageSource.message_id.in_([m.id for m in rows]))
        .order_by(MessageSource.position)
    ):
        sources.setdefault(source.message_id, []).append(source)
    return [message_out(m, sources.get(m.id, [])) for m in rows]


def create(db: Session, user_id) -> Conversation:
    """Reaproveita uma conversa vazia, para não acumular linhas sem uso."""
    empty = db.scalar(
        select(Conversation)
        .where(
            Conversation.user_id == user_id,
            ~exists().where(Message.conversation_id == Conversation.id),
        )
        .limit(1)
    )
    if empty:
        return empty
    conversation = Conversation(user_id=user_id, title=NEW_TITLE)
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def remove(db: Session, user_id, conversation_id) -> None:
    owned(db, user_id, conversation_id)
    db.execute(delete(Conversation).where(Conversation.id == conversation_id))
    db.commit()


def _prepare(db: Session, user_id, conversation_id, document_ids, model):
    owned(db, user_id, conversation_id)
    mine = [Document.user_id == user_id, Document.status != "deleting"]
    if document_ids is not None:
        mine.append(Document.id.in_(document_ids))
        if db.scalar(select(func.count()).where(*mine)) != len(set(document_ids)):
            raise not_found()
    ready = select(func.count()).where(
        *mine, Document.status == "ready", Document.embedding_model == model
    )
    if not db.scalar(ready):
        raise AppError(409, "NO_READY_DOCUMENTS", "Envie um documento e espere ficar pronto.")
    history = db.execute(
        select(Message.role, Message.content)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.desc())
        .limit(HISTORY)
    ).all()
    return [(role, content) for role, content in reversed(history)]


def _rewrite(llm: LLMProvider, history, question: str, usage: list[LLMResult]) -> str:
    try:
        result = llm.generate_json(
            prompt.REWRITE_SYSTEM, prompt.rewrite_prompt(history, question), prompt.REWRITE_SCHEMA
        )
    except ProviderError:
        return question
    usage.append(result)
    rewritten = result.data.get("question")
    if isinstance(rewritten, str) and rewritten.strip():
        return rewritten.strip()[:1000]
    return question


def _generate(llm: LLMProvider, question: str, sources: dict[str, str], usage) -> dict:
    """Uma nova tentativa quando o formato vem errado."""
    last: ProviderError | None = None
    for _ in range(2):
        try:
            result = llm.generate_json(
                prompt.SYSTEM, prompt.answer_prompt(question, sources), prompt.ANSWER_SCHEMA
            )
        except AnswerTooLong:
            raise
        except ProviderError as error:
            last = error
            continue
        usage.append(result)
        data = result.data
        if isinstance(data.get("answerable"), bool) and (
            not data["answerable"]
            or (isinstance(data.get("answer"), str) and isinstance(data.get("citations"), list))
        ):
            return data
        last = ProviderError("formato de resposta inesperado")
    raise last


def _tokens(usage: list[LLMResult], field: str) -> int | None:
    values = [getattr(u, field) for u in usage if getattr(u, field) is not None]
    return sum(values) if values else None


def ask(
    sessions: sessionmaker,
    embeddings: EmbeddingProvider | None,
    llm: LLMProvider | None,
    user_id: uuid.UUID,
    conversation_id: uuid.UUID,
    content: str,
    document_ids: list[uuid.UUID] | None,
) -> tuple[MessageOut, MessageOut]:
    if embeddings is None or llm is None:
        raise ai_unavailable()
    with sessions.begin() as db:
        history = _prepare(db, user_id, conversation_id, document_ids, embeddings.model)
        day = quotas.reserve(db, user_id, "questions")

    # Nenhuma conexão com o banco fica aberta durante as chamadas de IA.
    try:
        usage: list[LLMResult] = []
        question = _rewrite(llm, history, content, usage) if history else content
        vector = embeddings.embed([question])[0]
        with sessions() as db:
            found = retrieval.search(db, user_id, vector, embeddings.model, document_ids)
        chunks = {f"S{n}": chunk for n, chunk in enumerate(found, start=1)}
        texts = {key: chunk.content for key, chunk in chunks.items()}
        data = _generate(llm, question, texts, usage) if chunks else {"answerable": False}
        return _save(sessions, user_id, conversation_id, content, data, chunks, llm.model, usage)
    except AnswerTooLong as error:  # o modelo respondeu e gastou cota: sem estorno
        raise AppError(
            422, "ANSWER_TOO_LONG",
            "A resposta ficou longa demais. Faça uma pergunta mais específica.",
        ) from error
    except ProviderError as error:
        with sessions.begin() as db:
            quotas.refund(db, user_id, "questions", day)
        logger.warning("provedor de IA: %s", error)
        raise ai_unavailable() from error


def _save(sessions, user_id, conversation_id, content, data, chunks, model, usage):
    with sessions.begin() as db:
        conversation = owned(db, user_id, conversation_id, lock=True)
        # um documento pode ter sido excluído enquanto o modelo respondia
        alive = set(db.scalars(
            select(Document.id)
            .where(
                Document.id.in_([c.document_id for c in chunks.values()]),
                Document.user_id == user_id,
                Document.status == "ready",
            )
            .with_for_update(read=True)
        ))
        cited = None
        if data["answerable"]:
            available = {k: c.content for k, c in chunks.items() if c.document_id in alive}
            cited = apply_citations(data["answer"], data["citations"], available)

        question = Message(conversation_id=conversation_id, role="user", content=content)
        db.add(question)
        db.flush()
        reply = Message(
            conversation_id=conversation_id,
            role="assistant",
            content=cited.content if cited else REFUSAL,
            answerable=cited is not None,
            model=model,
            input_tokens=_tokens(usage, "input_tokens"),
            output_tokens=_tokens(usage, "output_tokens"),
        )
        db.add(reply)
        db.flush()
        sources = [
            MessageSource(
                message_id=reply.id,
                document_id=chunks[c.source_id].document_id,
                document_name=chunks[c.source_id].filename,
                page_number=chunks[c.source_id].page_number,
                excerpt=c.excerpt,
                position=c.position,
            )
            for c in (cited.citations if cited else [])
        ]
        db.add_all(sources)
        if conversation.title == NEW_TITLE:
            conversation.title = " ".join(content.split())[:60]
        conversation.updated_at = func.now()
        db.flush()
        db.refresh(question)
        db.refresh(reply)
        return message_out(question, []), message_out(reply, sources)
