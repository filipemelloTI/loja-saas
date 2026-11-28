-- Estoque: entrada com custo médio, saída limitada ao saldo, aparelho por IMEI,
-- custo só para o Dono, quantidade só pelas funções, isolamento por loja.
begin;
select plan(22);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into ids values
  ('dono_a', testes.criar_usuario('dono.est.a@teste.local')),
  ('tec_a',  testes.criar_usuario('tec.est.a@teste.local')),
  ('dono_b', testes.criar_usuario('dono.est.b@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteEstoque', '{servico,estoque}', 5);
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja A', id, '{servico,estoque}' from planos where nome = 'TesteEstoque' returning id)
insert into ids select 'loja_a', id from l;
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja B', id, '{servico,estoque}' from planos where nome = 'TesteEstoque' returning id)
insert into ids select 'loja_b', id from l;
insert into membros (loja_id, user_id, nome, perfil) values
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'dono_a'), 'Dono A', 'dono'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'tec_a'),  'Tec A',  'tecnico'),
  ((select id from ids where chave = 'loja_b'), (select id from ids where chave = 'dono_b'), 'Dono B', 'dono');

-- Dono: fornecedor e compra ------------------------------------------------------
select testes.entrar_como((select id from ids where chave = 'dono_a'));
with f as (insert into fornecedores (loja_id, nome, telefones)
  values ((select id from ids where chave = 'loja_a'), 'Distribuidora X', '{11999990000}') returning id)
insert into ids select 'forn', id from f;

select throws_ok(
  $$select registrar_entrada('compra', null, current_date, 'pix', null,
    '[{"tipo":"item","nome":"Tela X","tipo_item":"peca","quantidade":2,"custo":10}]')$$,
  'P0001', 'Escolha o fornecedor da compra.', 'Compra exige fornecedor');

select lives_ok(
  format($$insert into ids select 'compra1', registrar_entrada('compra', %L, current_date, 'pix', null,
    '[{"tipo":"item","nome":"Tela X","tipo_item":"peca","quantidade":2,"custo":10}]')$$,
    (select id from ids where chave = 'forn')),
  'Dono registra compra de item novo');
insert into ids select 'tela', id from estoque_itens where nome = 'Tela X';

select lives_ok(
  format($$select registrar_entrada('compra', %L, current_date, 'pix', null,
    '[{"tipo":"item","nome":"  tela x ","quantidade":2,"custo":20}]')$$,
    (select id from ids where chave = 'forn')),
  'Mesmo nome com espaços e maiúsculas soma no item');
select is((select count(*)::int from estoque_itens where loja_id = (select id from ids where chave = 'loja_a')), 1,
  'Não duplicou o item');
select is((select quantidade from estoque_itens where id = (select id from ids where chave = 'tela')), 4, 'Saldo 4');
select is((select custo_medio from estoque_itens_custo where item_id = (select id from ids where chave = 'tela')), 15.00::numeric,
  'Custo médio (2×10 + 2×20) ÷ 4 = 15');
select is((select total from compras where id = (select id from ids where chave = 'compra1')), 20.00::numeric,
  'Total da compra');

-- Saídas ---------------------------------------------------------------------------
select throws_ok(
  format($$select registrar_saida(%L, null, 5, 'perda', null)$$, (select id from ids where chave = 'tela')),
  'P0001', 'Só há 4 em estoque.', 'Saída maior que o saldo é recusada');
select lives_ok(
  format($$select registrar_saida(%L, null, 1, 'perda', 'Quebrou na bancada')$$, (select id from ids where chave = 'tela')),
  'Saída de 1 por perda');
select is((select quantidade from estoque_itens where id = (select id from ids where chave = 'tela')), 3, 'Saldo 3');
select is(
  (select c.custo_unitario from estoque_movimentos m join estoque_movimentos_custo c on c.movimento_id = m.id
   where m.item_id = (select id from ids where chave = 'tela') and m.direcao = 'saida'),
  15.00::numeric, 'Saída leva o custo médio');

select throws_ok(
  format($$update estoque_itens set quantidade = 99 where id = %L$$, (select id from ids where chave = 'tela')),
  'P0001', 'A quantidade muda só por entrada ou saída de estoque.', 'Quantidade não muda por update direto');

-- Aparelhos ------------------------------------------------------------------------
select lives_ok(
  $$select registrar_entrada('inventario', null, null, null, null,
    '[{"tipo":"aparelho","marca":"Apple","modelo":"iPhone 12","cor":"Azul","armazenamento":"128 GB","condicao":"seminovo","bateria":"87","imei":"350000000000001","preco_venda":"2500","custo":"1800"}]')$$,
  'Inventário inicial de aparelho');
insert into ids select 'iphone', id from aparelhos where imei = '350000000000001';
select is((select situacao from aparelhos where id = (select id from ids where chave = 'iphone')), 'disponivel', 'Entra disponível');
select throws_ok(
  $$select registrar_entrada('inventario', null, null, null, null,
    '[{"tipo":"aparelho","marca":"Apple","modelo":"iPhone 12","condicao":"seminovo","imei":"350000000000001","custo":"1"}]')$$,
  'P0001', 'Já existe um aparelho com o IMEI 350000000000001 no estoque.', 'IMEI repetido no estoque ativo');
select throws_ok(
  format($$update aparelhos set situacao = 'vendido' where id = %L$$, (select id from ids where chave = 'iphone')),
  'P0001', 'A saída do aparelho é registrada pela venda ou pela baixa.', 'Situação final não muda por update');
select lives_ok(
  format($$select registrar_saida(null, %L, null, 'devolucao_fornecedor', null)$$, (select id from ids where chave = 'iphone')),
  'Baixa do aparelho');
select lives_ok(
  $$select registrar_entrada('inventario', null, null, null, null,
    '[{"tipo":"aparelho","marca":"Apple","modelo":"iPhone 12","condicao":"seminovo","imei":"350000000000001","custo":"1500"}]')$$,
  'Depois da baixa o mesmo IMEI pode voltar');
select testes.sair();

-- Técnico: consulta sem custo ------------------------------------------------------
select testes.entrar_como((select id from ids where chave = 'tec_a'));
select is((select quantidade from estoque_itens where nome = 'Tela X'), 3, 'Técnico vê o saldo');
select is(
  (select count(*)::int from (
    select 1 from estoque_itens_custo union all select 1 from aparelhos_custo union all
    select 1 from compras union all select 1 from fornecedores union all select 1 from estoque_movimentos_custo) x),
  0, 'Técnico não vê custo, compras nem fornecedores');
select throws_ok(
  $$select registrar_saida((select id from estoque_itens where nome = 'Tela X'), null, 1, 'perda', null)$$,
  'P0001', 'Só o Dono registra entrada e saída de estoque.', 'Técnico não dá saída');
select testes.sair();

-- Outra loja -----------------------------------------------------------------------
select testes.entrar_como((select id from ids where chave = 'dono_b'));
select is((select count(*)::int from estoque_itens) + (select count(*)::int from aparelhos)
          + (select count(*)::int from estoque_movimentos), 0, 'Outra loja não vê nada');
select testes.sair();

select * from finish();
rollback;
