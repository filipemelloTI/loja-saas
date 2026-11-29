-- Listas de fornecedor: só o Dono, lista nova desativa a anterior, DePara
-- único por texto, isolamento por loja.
begin;
select plan(10);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into ids values
  ('dono_a',  testes.criar_usuario('dono.lis.a@teste.local')),
  ('atend_a', testes.criar_usuario('atend.lis.a@teste.local')),
  ('dono_b',  testes.criar_usuario('dono.lis.b@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteListas', '{servico,estoque,fornecedores}', 5);
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja A', id, '{servico,estoque,fornecedores}' from planos where nome = 'TesteListas' returning id)
insert into ids select 'loja_a', id from l;
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja B', id, '{servico,estoque,fornecedores}' from planos where nome = 'TesteListas' returning id)
insert into ids select 'loja_b', id from l;
insert into membros (loja_id, user_id, nome, perfil) values
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'dono_a'),  'Dono A',  'dono'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'atend_a'), 'Atend A', 'atendente'),
  ((select id from ids where chave = 'loja_b'), (select id from ids where chave = 'dono_b'),  'Dono B',  'dono');
insert into fornecedores (loja_id, nome) values ((select id from ids where chave = 'loja_a'), 'TM');
insert into ids select 'tm', id from fornecedores where nome = 'TM' and loja_id = (select id from ids where chave = 'loja_a');

create temp table j (k text primary key, v jsonb) on commit drop;
grant select on j to authenticated;
insert into j values
  ('itens', '[{"modelo_texto":"IPHONE 15 PRO 128GB","cor":"PRETO","preco":8900,"regiao":"Americano","condicao":"Lacrado","categoria":"iphone","texto_original":"♻️ IPHONE 15 PRO"}]'),
  ('erros', '[{"texto":"bloco estranho","motivo":"Nenhum preço extraído do bloco"}]');

select testes.entrar_como((select id from ids where chave = 'atend_a'));
select throws_ok(format($$select registrar_lista(%L, 'x', '[]', '[]')$$, (select id from ids where chave='tm')),
  'P0001', 'Só o Dono registra listas de fornecedor.', 'Atendente não registra lista');
select is((select count(*)::int from fornecedores), 0, 'Atendente não vê fornecedores');
select testes.sair();

select testes.entrar_como((select id from ids where chave = 'dono_a'));
select lives_ok(format($$insert into ids select 'l1', registrar_lista(%L, 'lista 1', (select v from j where k='itens'), (select v from j where k='erros'))$$,
  (select id from ids where chave='tm')), 'Dono registra a primeira lista');
select is((select count(*)::int from lista_itens where lista_id = (select id from ids where chave='l1')), 1, 'Itens gravados');
select is((select count(*)::int from lista_erros where lista_id = (select id from ids where chave='l1')), 1, 'Erros gravados');
select lives_ok(format($$insert into ids select 'l2', registrar_lista(%L, 'lista 2', (select v from j where k='itens'), '[]')$$,
  (select id from ids where chave='tm')), 'Segunda lista do mesmo fornecedor');
select is((select ativa from listas_fornecedor where id = (select id from ids where chave='l1')), false, 'A lista anterior foi desativada');
select is((select count(*)::int from listas_fornecedor where ativa), 1, 'Uma lista ativa por fornecedor');
insert into depara (loja_id, texto, produto) values ((select id from ids where chave='loja_a'), 'IPHONE 15 PRO 128GB', 'iPhone 15 Pro 128GB');
select throws_ok($$insert into depara (loja_id, texto, produto) select loja_id, ' iphone 15 pro 128gb ', 'Outro' from depara limit 1$$,
  '23505', null, 'DePara não repete o mesmo texto');
select testes.sair();

select testes.entrar_como((select id from ids where chave = 'dono_b'));
select is((select count(*)::int from listas_fornecedor) + (select count(*)::int from depara), 0, 'Outra loja não vê nada');
select testes.sair();

select * from finish();
rollback;
