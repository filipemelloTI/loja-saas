-- Estoque Fase B: peça do estoque na OS (baixa na entrega, custo médio) e
-- OS de conserto do aparelho do estoque (custo soma ao aparelho).
begin;
select plan(16);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into ids values
  ('dono_a', testes.criar_usuario('dono.eos.a@teste.local')),
  ('tec_a',  testes.criar_usuario('tec.eos.a@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteEstoqueOS', '{servico,estoque}', 5);
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja A', id, '{servico,estoque}' from planos where nome = 'TesteEstoqueOS' returning id)
insert into ids select 'loja_a', id from l;
insert into membros (loja_id, user_id, nome, perfil) values
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'dono_a'), 'Dono A', 'dono'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'tec_a'),  'Tec A',  'tecnico');

-- Estoque inicial: 2 telas a 100 e um aparelho a 1000.
select testes.entrar_como((select id from ids where chave = 'dono_a'));
select registrar_entrada('inventario', null, null, null, null,
  '[{"tipo":"item","nome":"Tela Y","quantidade":2,"custo":100},
    {"tipo":"aparelho","marca":"Apple","modelo":"iPhone 11","condicao":"seminovo","imei":"351111111111111","custo":1000}]');
select testes.sair();
insert into ids select 'tela', id from estoque_itens where nome = 'Tela Y' and loja_id = (select id from ids where chave = 'loja_a');
insert into ids select 'ap', id from aparelhos where imei = '351111111111111' and loja_id = (select id from ids where chave = 'loja_a');

-- Técnico abre a OS de conserto do aparelho ------------------------------------
select testes.entrar_como((select id from ids where chave = 'tec_a'));
select throws_ok(
  format($$insert into ordens_servico (loja_id, interna, aparelho_tipo, defeito_relatado, aparelho_estoque_id)
           values (%L, true, 'celular', 'x', %L)$$, (select id from ids where chave = 'loja_a'), (select id from ids where chave = 'ap')),
  'P0001', 'A OS de conserto do aparelho é aberta pela ficha do aparelho.', 'Ligação ao aparelho só pela função');
select lives_ok(
  format($$insert into ids select 'os', abrir_os_aparelho(%L, 'Trocar tela')$$, (select id from ids where chave = 'ap')),
  'Técnico abre a OS de conserto do aparelho');
select throws_ok(
  format($$select abrir_os_aparelho(%L, 'De novo')$$, (select id from ids where chave = 'ap')),
  'P0001', null, 'Só uma OS de conserto aberta por aparelho');
select is((select situacao from aparelhos where id = (select id from ids where chave = 'ap')), 'em_preparacao',
  'Aparelho vai para Em preparação');
select ok((select interna from ordens_servico where id = (select id from ids where chave = 'os')), 'A OS é interna');

-- Peça do estoque lançada pelo técnico; mais do que há no saldo ---------------
select lives_ok(
  format($$with x as (insert into os_pecas (loja_id, os_id, item_id, descricao, quantidade, preco_unitario)
           values (%L, %L, %L, 'Tela Y', 3, 0) returning id) insert into ids select 'peca', id from x$$,
    (select id from ids where chave = 'loja_a'), (select id from ids where chave = 'os'), (select id from ids where chave = 'tela')),
  'Técnico lança peça do estoque');
select is(pecas_sem_custo((select id from ids where chave = 'os')), 0, 'Peça do estoque não fica com custo pendente');
select testes.sair();

update ordens_servico set status = 'pronto' where id = (select id from ids where chave = 'os');

select testes.entrar_como((select id from ids where chave = 'tec_a'));
select throws_ok(
  format($$select entregar_os(%L)$$, (select id from ids where chave = 'os')),
  'P0001', 'Falta Tela Y no estoque: há 2, a OS usa 3.', 'Saldo curto barra a entrega');
select testes.sair();

-- Dono não digita custo de peça do estoque ---------------------------------------
select testes.entrar_como((select id from ids where chave = 'dono_a'));
select throws_ok(
  format($$insert into os_pecas_custo (peca_id, loja_id, custo_unitario) values (%L, %L, 5)$$,
    (select id from ids where chave = 'peca'), (select id from ids where chave = 'loja_a')),
  'P0001', 'O custo desta peça vem do estoque, na entrega.', 'Custo da peça do estoque não é digitado');
update os_pecas set quantidade = 1 where id = (select id from ids where chave = 'peca');
-- Peça à mão sem custo: a entrega falha DEPOIS da baixa, e a baixa tem de ser desfeita.
insert into os_pecas (loja_id, os_id, descricao, quantidade, preco_unitario)
values ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'os'), 'Cola', 1, 0);
select throws_ok(
  format($$select entregar_os(%L)$$, (select id from ids where chave = 'os')),
  'P0001', 'O Dono precisa preencher o custo de todas as peças antes da entrega.', 'Entrega falha por outra peça');
select is((select quantidade from estoque_itens where id = (select id from ids where chave = 'tela')), 2,
  'Entrega que falhou não baixou o estoque');
insert into os_pecas_custo (peca_id, loja_id, custo_unitario)
select id, loja_id, 10 from os_pecas where os_id = (select id from ids where chave = 'os') and descricao = 'Cola';
select lives_ok(format($$select entregar_os(%L)$$, (select id from ids where chave = 'os')), 'Entrega com saldo');

select is((select quantidade from estoque_itens where id = (select id from ids where chave = 'tela')), 1, 'Saldo baixou 1');
select is((select custo_unitario from os_pecas_custo where peca_id = (select id from ids where chave = 'peca')), 100.00::numeric,
  'Peça recebe o custo médio do estoque');
select is(
  (select os_id from estoque_movimentos where item_id = (select id from ids where chave = 'tela') and motivo = 'os'),
  (select id from ids where chave = 'os'), 'Movimento de saída aponta a OS');
select is((select custo from aparelhos_custo where aparelho_id = (select id from ids where chave = 'ap')), 1110.00::numeric,
  'Custo das peças (100 + 10) soma ao aparelho');
select testes.sair();

select * from finish();
rollback;
