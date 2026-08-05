-- Corrige os clientes que nasceram com `tipo_perfil = 'educador'`.
--
-- Causa: `criarLoginCliente` chama `admin.auth.admin.createUser` passando
-- `app_metadata: { tipo_perfil: 'cliente' }`, mas o GoTrue grava o
-- `raw_app_meta_data` DEPOIS do INSERT em `auth.users`. O trigger
-- `handle_new_user` (Spec 14) roda no INSERT, não encontra o `tipo_perfil` e cai
-- no fallback `'educador'`. O `auth.users` fica correto; o `profiles`, errado.
--
-- Estrago em produção (5 contas): o cliente caía no `/onboarding` de educador em
-- vez da própria conta, conseguia abrir `/painel` e ainda aparecia como destino
-- na lista "mover para gestor" do master.
--
-- A correção no app (reconciliar o profile logo após o createUser) impede novos
-- casos. Esta migration conserta os que já existem.
--
-- Regra: alinhar `profiles.tipo_perfil` ao `auth.users.raw_app_meta_data`, que é
-- o que o trigger PRETENDIA ter lido. Só toca em quem o metadata diz ser
-- 'cliente' — educador de auto-cadastro (sem `tipo_perfil` no metadata) e master
-- ficam intactos.
update public.profiles p
set tipo_perfil = 'cliente'
from auth.users u
where u.id = p.id
  and u.raw_app_meta_data ->> 'tipo_perfil' = 'cliente'
  and p.tipo_perfil <> 'cliente';
