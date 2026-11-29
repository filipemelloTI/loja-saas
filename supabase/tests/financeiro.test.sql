-- Financeiro: competência no fuso de São Paulo, venda cancelada fora,
-- despesas, comissão com saldo e só o Dono.
begin;
select plan(11);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into ids values
  ('dono_a',  testes.criar_usuario('dono.fin.a@teste.local')),
  ('atend_a', testes.criar_usuario('atend.fin.a@teste.local')),
  ('tec_u',   testes.criar_usuario('tec.fin.a@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteFin', '{servico,estoque,vendas,financeiro}', 5);
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja A', id, '{servico,estoque,vendas,financeiro}' from planos where nome = 'TesteFin' returning id)
insert into ids select 'loja_a', id from l;
insert into membros (loja_id, user_id, nome, perfil) values
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'dono_a'),  'Dono A',  'dono'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'atend_a'), 'Atend A', 'atendente'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'tec_u'),   'Tec A',   'tecnico');
insert into ids select 'tec', id from membros where user_id = (select id from ids where chave = 'tec_u');

-- Duas OS entregues: uma às 23h30 do último dia de novembro (Brasília), outra em dezembro.
insert into ordens_servico (loja_id, interna, aparelho_tipo, defeito_relatado)
values ((select id from ids where chave = 'loja_a'), true, 'celular', 'Nov'),
       ((select id from ids where chave = 'loja_a'), true, 'celular', 'Dez');
insert into os_fechamento (os_id, loja_id, total, custo_pecas, comissao_percentual, comissao, lucro, tecnico_id, fechado_em)
select o.id, o.loja_id, 650, 280, 30, 111, 259, (select id from ids where chave = 'tec'),
       case when o.defeito_relatado = 'Nov' then '2026-11-30 23:30:00-03'::timestamptz else '2026-12-02 10:00:00-03'::timestamptz end
  from ordens_servico o where o.loja_id = (select id from ids where chave = 'loja_a');

-- Duas vendas em novembro, uma cancelada.
insert into estoque_itens (loja_id, tipo, nome) values ((select id from ids where chave = 'loja_a'), 'acessorio', 'Capa Fin');
insert into vendas (loja_id, numero, subtotal, desconto, total, status, criado_em)
values ((select id from ids where chave = 'loja_a'), 1, 100, 0, 100, 'concluida', '2026-11-10 12:00:00-03'),
       ((select id from ids where chave = 'loja_a'), 2, 999, 0, 999, 'cancelada', '2026-11-11 12:00:00-03');
insert into venda_itens (loja_id, venda_id, item_id, descricao, quantidade, preco_unitario)
select v.loja_id, v.id, (select id from estoque_itens where nome = 'Capa Fin' and loja_id = v.loja_id), 'Capa', 2, v.total / 2
  from vendas v where v.loja_id = (select id from ids where chave = 'loja_a');
insert into venda_itens_custo (venda_item_id, loja_id, custo_unitario)
select i.id, i.loja_id, 20 from venda_itens i where i.loja_id = (select id from ids where chave = 'loja_a');

select testes.entrar_como((select id from ids where chave = 'atend_a'));
select throws_ok($$select resumo_financeiro('2026-11-01', '2026-11-30')$$, 'P0001', 'Só o Dono vê o financeiro.', 'Atendente não vê o financeiro');
select testes.sair();

select testes.entrar_como((select id from ids where chave = 'dono_a'));
insert into despesas (loja_id, data, descricao, categoria, valor)
values ((select id from ids where chave = 'loja_a'), '2026-11-05', 'Aluguel', 'fixa', 1500),
       ((select id from ids where chave = 'loja_a'), '2026-12-05', 'Aluguel', 'fixa', 1500);

create temp table r on commit drop as select resumo_financeiro('2026-11-01', '2026-11-30') as j;
select is((select (j -> 'os' ->> 'quantidade')::int from r), 1, 'OS das 23h30 de 30/11 conta em novembro');
select is((select (j -> 'os' ->> 'receita')::numeric from r), 650::numeric, 'Receita das OS');
select is((select (j -> 'os' ->> 'comissao')::numeric from r), 111::numeric, 'Comissão das OS');
select is((select (j -> 'vendas' ->> 'receita')::numeric from r), 100::numeric, 'Venda cancelada não entra');
select is((select (j -> 'vendas' ->> 'custo')::numeric from r), 40::numeric, 'Custo dos itens vendidos');
select is((select (j ->> 'despesas')::numeric from r), 1500::numeric, 'Despesa de dezembro fica fora');
select is((select (j -> 'comissoes' -> 0 ->> 'saldo')::numeric from r), 222::numeric, 'Saldo de comissão soma todas as OS');

select throws_ok(format($$select registrar_pagamento_comissao(%L, 300, '2026-11-30', null)$$, (select id from ids where chave = 'tec')),
  'P0001', 'O pagamento passa do saldo de comissão (R$ 222,00).', 'Não paga mais que o saldo');
select lives_ok(format($$select registrar_pagamento_comissao(%L, 200, '2026-11-30', 'Pix')$$, (select id from ids where chave = 'tec')),
  'Registra pagamento de comissão');
select throws_ok($$select resumo_financeiro('2026-11-30', '2026-11-01')$$, 'P0001', 'Período inválido.', 'Período invertido');
select testes.sair();

select * from finish();
rollback;
