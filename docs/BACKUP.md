# Cópia de segurança e aviso de site fora do ar

## Cópia do banco

A tarefa [`backup.yml`](../.github/workflows/backup.yml) roda todo dia: copia o banco, cifra (AES-256, `gpg`), recupera em um banco descartável para provar que abre e guarda por 30 dias no próprio GitHub. Se falhar, o GitHub avisa por e-mail.

**Não entra na cópia:** os PDFs, que ficam no armazenamento de objetos (R2 ou B2). Perdido o bucket, os documentos precisam ser enviados de novo.

### Ligar (uma vez)

1. Invente uma senha longa (24 caracteres ou mais) e **guarde em um gerenciador de senhas**. Sem ela, nenhuma cópia abre.
2. No GitHub: **Settings** > **Secrets and variables** > **Actions** > **New repository secret**.
   - `BACKUP_PASSPHRASE`: a senha do passo 1.
   - `BACKUP_DATABASE_URL`: a conexão **direta** do dono (o mesmo valor de `DATABASE_URL_DIRECT`). O usuário `nexus_app` não serve: o RLS esconderia as linhas.
3. **Actions** > **Cópia de segurança** > **Run workflow**.

### Recuperar

1. Em **Actions**, abra a execução do dia desejado e baixe `copia-do-banco`.
2. Crie um banco **vazio** (no Neon, um banco novo). O papel `nexus_app` precisa existir ([script](../backend/scripts/create_app_role.sql)).
3. Em um computador com `gpg` e PostgreSQL 18 (só as ferramentas), na pasta `backend`, com `BACKUP_PASSPHRASE` e `RESTORE_DATABASE_URL` (dono, banco vazio) definidas:

```bash
uv run python -m app.backup restore nexus-AAAA-MM-DD.dump.gpg
```

4. Rode `create_app_role.sql` no banco recuperado e aponte as duas URLs no Render para ele.

**Antes de tornar o repositório público:** apague as cópias em **Actions** e leve a cópia para outro lugar. A tarefa se recusa a copiar em repositório público.

## Vigia do site

A tarefa [`vigia.yml`](../.github/workflows/vigia.yml) confere a cada 3 horas se o site responde, se o banco atende, se os cabeçalhos de segurança continuam e se o que deve estar fechado está. Falhou, o GitHub avisa por e-mail. Para testar o aviso: **Actions** > **Vigia do site** > **Run workflow** marcando **Falhar de propósito**.

O GitHub desliga tarefas agendadas depois de 60 dias sem atividade no repositório.
