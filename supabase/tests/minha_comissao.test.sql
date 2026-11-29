-- Técnico vê só a própria comissão, e só com a opção ligada pelo Dono.
begin;
select plan(5);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select on ids to authenticated;

insert into ids values
  ('tec1_u', testes.criar_usuario('tec1.mc@teste.local')),
  ('tec2_u', testes.criar_usuario('tec2.mc@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteMinhaCom', '{servico}', 5);
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja A', id, '{servico}' from planos where nome = 'TesteMinhaCom' returning id)
insert into ids select 'loja', id from l;
insert into membros (loja_id, user_id, nome, perfil) values
  ((select id from ids where chave = 'loja'), (select id from ids where chave = 'tec1_u'), 'Tec 1', 'tecnico'),
  ((select id from ids where chave = 'loja'), (select id from ids where chave = 'tec2_u'), 'Tec 2', 'tecnico');
insert into ids select 'tec1', id from membros where user_id = (select id from ids where chave = 'tec1_u');
insert into ids select 'tec2', id from membros where user_id = (select id from ids where chave = 'tec2_u');

insert into ordens_servico (loja_id, interna, aparelho_tipo, defeito_relatado)
values ((select id from ids where chave = 'loja'), true, 'celular', 'A'), ((select id from ids where chave = 'loja'), true, 'celular', 'B');
insert into os_fechamento (os_id, loja_id, total, custo_pecas, comissao_percentual, comissao, lucro, tecnico_id, fechado_em)
select o.id, o.loja_id, 650, 280, 30, case o.defeito_relatado when 'A' then 111 else 50 end, 0,
       case o.defeito_relatado when 'A' then (select id from ids where chave = 'tec1') else (select id from ids where chave = 'tec2') end,
       '2026-11-10 10:00:00-03'
  from ordens_servico o where o.loja_id = (select id from ids where chave = 'loja');

select testes.entrar_como((select id from ids where chave = 'tec1_u'));
select is(minha_comissao('2026-11-01', '2026-11-30'), null, 'Opção desligada: nada');
select is((select count(*)::int from os_fechamento), 0, 'Técnico continua sem ler os_fechamento');
select testes.sair();

update config_loja set tecnico_ve_propria_comissao = true where loja_id = (select id from ids where chave = 'loja');

select testes.entrar_como((select id from ids where chave = 'tec1_u'));
select is((minha_comissao('2026-11-01', '2026-11-30') ->> 'ganhou_periodo')::numeric, 111::numeric, 'Vê só a própria comissão');
select is(jsonb_array_length(minha_comissao('2026-11-01', '2026-11-30') -> 'os'), 1, 'Só as próprias OS');
select is((minha_comissao('2026-12-01', '2026-12-31') ->> 'ganhou_periodo')::numeric, 0::numeric, 'Outro mês: zero');
select testes.sair();

select * from finish();
rollback;
