-- Listas recebidas pelo WhatsApp: só o servidor grava, mensagem repetida não
-- duplica, loja sem o módulo não recebe, e a lista colada continua igual.
begin;
select plan(8);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated, service_role;

insert into ids values ('dono_a', testes.criar_usuario('dono.dtf.a@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteDatafy', '{servico,estoque,fornecedores}', 5);
with l as (insert into lojas (nome, plano_id, modulos, datafy_phone_number_id)
  select 'Loja A', id, '{servico,estoque,fornecedores}', 'PNID-A' from planos where nome = 'TesteDatafy' returning id)
insert into ids select 'loja_a', id from l;
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja Sem', id, '{servico}' from planos where nome = 'TesteDatafy' returning id)
insert into ids select 'loja_sem', id from l;
insert into membros (loja_id, user_id, nome, perfil)
values ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'dono_a'), 'Dono A', 'dono');
insert into fornecedores (loja_id, nome, telefones) values
  ((select id from ids where chave = 'loja_a'), 'TM', '{11988887777}'),
  ((select id from ids where chave = 'loja_sem'), 'X', '{11977776666}');
insert into ids select 'tm', id from fornecedores where nome = 'TM' and loja_id = (select id from ids where chave = 'loja_a');
insert into ids select 'x', id from fornecedores where nome = 'X' and loja_id = (select id from ids where chave = 'loja_sem');

create temp table j (k text primary key, v jsonb) on commit drop;
grant select on j to authenticated, service_role;
insert into j values ('itens', '[{"modelo_texto":"IPHONE 15 128GB","cor":"PRETO","preco":4500,"condicao":"Lacrado","categoria":"iphone","texto_original":"x"}]');

grant select on ids to anon;
set local role anon;
select throws_ok(
  format($$select registrar_lista_recebida(%L, %L, 'lista', '[]', '[]', 'MSG1')$$, (select id from ids where chave='loja_a'), (select id from ids where chave='tm')),
  '42501', null, 'Visitante anônimo não chama a função do webhook');
reset role;

set local role service_role;
select lives_ok(
  format($$insert into ids select 'l1', registrar_lista_recebida(%L, %L, 'lista', (select v from j where k='itens'), '[]', 'MSG1')$$,
    (select id from ids where chave='loja_a'), (select id from ids where chave='tm')),
  'Servidor grava a lista recebida');
select is((select origem from listas_fornecedor where id = (select id from ids where chave='l1')), 'whatsapp', 'Origem WhatsApp');
select is(
  registrar_lista_recebida((select id from ids where chave='loja_a'), (select id from ids where chave='tm'), 'lista', (select v from j where k='itens'), '[]', 'MSG1'),
  null, 'Mesma mensagem não vira outra lista');
select is((select count(*)::int from listas_fornecedor where loja_id = (select id from ids where chave='loja_a')), 1, 'Continua uma lista');
select is(
  registrar_lista_recebida((select id from ids where chave='loja_sem'), (select id from ids where chave='x'), 'lista', '[]', '[]', 'MSG2'),
  null, 'Loja sem o módulo Fornecedores não recebe');
reset role;

select testes.entrar_como((select id from ids where chave = 'dono_a'));
select throws_ok(
  format($$select registrar_lista_recebida(%L, %L, 'lista', '[]', '[]', 'MSG3')$$, (select id from ids where chave='loja_a'), (select id from ids where chave='tm')),
  '42501', null, 'Usuário logado não chama a função do webhook');
select lives_ok(format($$select registrar_lista(%L, 'colada', (select v from j where k='itens'), '[]')$$, (select id from ids where chave='tm')),
  'Lista colada pelo Dono continua funcionando');
select testes.sair();

select * from finish();
rollback;
