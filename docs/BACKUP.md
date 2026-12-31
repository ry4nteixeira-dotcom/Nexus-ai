# Cópia de segurança e aviso de site fora do ar

## Cópia do banco

A tarefa [`backup.yml`](../.github/workflows/backup.yml) **está sem agendamento** e só roda à mão. Ela copia o banco, cifra (AES-256, `gpg`), recupera em um banco descartável para provar que abre e guarda em um bucket privado, fora do GitHub (num repositório público, o que fica no GitHub pode ser baixado por qualquer conta). Se falhar, o GitHub avisa por e-mail.

**Não entra na cópia:** os PDFs, que ficam no armazenamento de objetos (R2 ou B2). Perdido o bucket, os documentos precisam ser enviados de novo.

Para voltar a rodar todo dia, depois de ligar, acrescente em `on:` do `backup.yml`:

```yaml
  schedule:
    - cron: "17 6 * * *" # 3h17 em Brasília
```

### Ligar (uma vez)

1. Invente uma senha longa (24 caracteres ou mais) e **guarde em um gerenciador de senhas**. Sem ela, nenhuma cópia abre. Se já existe uma, mantenha.
2. No Backblaze B2, crie um bucket **novo e privado** só para as cópias, separado do dos PDFs.
3. No bucket, em **Lifecycle Settings**, escolha regras próprias: prefixo `backups/`, ocultar após 30 dias e apagar 1 dia depois de oculto. É o que cumpre o prazo de 30 dias informado a quem exclui a conta.
4. Em **Application Keys**, crie uma chave limitada a esse bucket com acesso **Write Only**: quem a roubar não lê nem apaga as cópias.
5. No GitHub: **Settings** > **Secrets and variables** > **Actions** > **New repository secret**:

| Segredo | Valor |
|---|---|
| `BACKUP_PASSPHRASE` | a senha do passo 1 |
| `BACKUP_DATABASE_URL` | a conexão **direta** do dono (o mesmo valor de `DATABASE_URL_DIRECT`). O usuário `nexus_app` não serve: o RLS esconderia as linhas |
| `BACKUP_STORAGE_KEY_ID` | `keyID` da chave do passo 4 |
| `BACKUP_STORAGE_KEY` | `applicationKey` da mesma chave |
| `BACKUP_STORAGE_BUCKET` | o nome do bucket |
| `BACKUP_STORAGE_ENDPOINT` | o `Endpoint` mostrado no bucket (`s3.<região>.backblazeb2.com`) |

6. **Actions** > **Cópia de segurança** > **Run workflow**, e confira se o arquivo apareceu no bucket, em `backups/`.

### Recuperar

1. No painel do B2, abra o bucket das cópias e baixe o arquivo do dia em `backups/`.
2. Crie um banco **vazio** (no Neon, um banco novo). O papel `nexus_app` precisa existir ([script](../backend/scripts/create_app_role.sql)).
3. Em um computador com `gpg` e PostgreSQL 18 (só as ferramentas), na pasta `backend`, com `BACKUP_PASSPHRASE` e `RESTORE_DATABASE_URL` (dono, banco vazio) definidas:

```bash
uv run python -m app.backup restore nexus-AAAA-MM-DD.dump.gpg
```

4. Rode `create_app_role.sql` no banco recuperado e aponte as duas URLs no Render para ele.

## Vigia do site

A tarefa [`vigia.yml`](../.github/workflows/vigia.yml) confere a cada 3 horas se o site responde, se o banco atende, se os cabeçalhos de segurança continuam e se o que deve estar fechado está. Falhou, o GitHub avisa por e-mail. Para testar o aviso: **Actions** > **Vigia do site** > **Run workflow** marcando **Falhar de propósito**.

O GitHub desliga tarefas agendadas depois de 60 dias sem atividade no repositório.
