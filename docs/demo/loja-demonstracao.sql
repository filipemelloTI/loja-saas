-- =====================================================================================
-- Loja de demonstração: dados FICTÍCIOS para mostrar o Gestow funcionando.
--
-- Antes: criar no painel de admin uma loja chamada exatamente "Loja Demonstração",
-- com um Dono e todos os módulos (Serviço, Estoque, Vendas, Fornecedores, Financeiro).
-- Depois: colar este arquivo inteiro no Supabase → SQL Editor e clicar em Run.
--
-- Só mexe na loja "Loja Demonstração". Não toca em nenhuma outra loja.
-- Roda as mesmas funções do sistema (entrada, venda, etapa da OS) como se fosse o Dono,
-- então estoque, custo e lucro ficam coerentes. Rodar duas vezes é recusado.
-- =====================================================================================
do $$
declare
  v_loja uuid;
  v_user uuid;
  v_cli uuid[];
  v_os uuid;
  v_ap uuid;
  v_item uuid;
  v_venda uuid;
  r record;
  i int;
begin
  -- Aceita variações de caixa, acento e espaço no nome ("loja demonstracao", "Loja Demonstração ").
  select l.id, m.user_id into v_loja, v_user
  from lojas l join membros m on m.loja_id = l.id and m.perfil = 'dono' and m.ativo
  where translate(lower(trim(l.nome)), 'çãâáàéêíóôõú', 'caaaaeeiooou') = 'loja demonstracao'
  limit 1;
  if v_loja is null then
    if exists (select 1 from lojas where translate(lower(trim(nome)), 'çãâáàéêíóôõú', 'caaaaeeiooou') = 'loja demonstracao') then
      raise exception 'Achei a Loja Demonstração, mas ela está sem Dono. Ligue o Dono à loja antes (comando do passo 2) e rode de novo.';
    end if;
    raise exception 'Não achei nenhuma loja chamada "Loja Demonstração". Confira o nome no painel de admin.';
  end if;
  if exists (select 1 from aparelhos where loja_id = v_loja) then
    raise exception 'A Loja Demonstração já tem dados. Nada foi feito.';
  end if;

  -- Daqui em diante, tudo como o Dono da loja de demonstração (as regras do banco valem).
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- Clientes
  insert into clientes (loja_id, nome, telefone) values
    (v_loja, 'Ana Paula Lima', '13988881111'),
    (v_loja, 'Marcos Vieira', '13988882222'),
    (v_loja, 'Juliana Rocha', '13988883333'),
    (v_loja, 'Ricardo Alves', '13988884444');
  select array_agg(id order by nome) into v_cli from clientes where loja_id = v_loja;

  -- Entrada no estoque: acessórios, peças e 18 aparelhos em várias cores
  perform registrar_entrada('inventario', null, null, null, 'Dados de demonstração', jsonb_build_array(
    jsonb_build_object('tipo','item','nome','Película 3D iPhone 13','tipo_item','acessorio','quantidade',2,'custo',8),
    jsonb_build_object('tipo','item','nome','Capinha anti-impacto Galaxy A54','tipo_item','acessorio','quantidade',1,'custo',12),
    jsonb_build_object('tipo','item','nome','Carregador 20W USB-C','tipo_item','acessorio','quantidade',9,'custo',35),
    jsonb_build_object('tipo','item','nome','Cabo USB-C 1m','tipo_item','acessorio','quantidade',14,'custo',9),
    jsonb_build_object('tipo','item','nome','Bateria iPhone 11','tipo_item','peca','quantidade',1,'custo',90),
    jsonb_build_object('tipo','item','nome','Tela iPhone 12','tipo_item','peca','quantidade',3,'custo',260),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 13','cor','Meia-noite','armazenamento','128 GB','condicao','seminovo','bateria',88,'imei','350000000000001','preco_venda',2900,'situacao','disponivel','custo',2100),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 13','cor','Estelar','armazenamento','128 GB','condicao','seminovo','bateria',91,'imei','350000000000002','preco_venda',2900,'situacao','disponivel','custo',2100),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 13','cor','Azul','armazenamento','128 GB','condicao','seminovo','bateria',86,'imei','350000000000003','preco_venda',2900,'situacao','disponivel','custo',2050),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 13','cor','Rosa','armazenamento','128 GB','condicao','seminovo','bateria',90,'imei','350000000000004','preco_venda',2900,'situacao','disponivel','custo',2100),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 13','cor','Azul','armazenamento','128 GB','condicao','seminovo','bateria',89,'imei','350000000000005','preco_venda',2900,'situacao','disponivel','custo',2100),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 13','cor','Meia-noite','armazenamento','128 GB','condicao','seminovo','bateria',92,'imei','350000000000006','preco_venda',2900,'situacao','disponivel','custo',2100),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 13','cor','Estelar','armazenamento','128 GB','condicao','seminovo','bateria',87,'imei','350000000000007','preco_venda',2900,'situacao','disponivel','custo',2100),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 12','cor','Preto','armazenamento','64 GB','condicao','seminovo','bateria',84,'imei','350000000000008','preco_venda',2300,'situacao','disponivel','custo',1650),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 12','cor','Branco','armazenamento','64 GB','condicao','seminovo','bateria',85,'imei','350000000000009','preco_venda',2300,'situacao','disponivel','custo',1650),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 12','cor','Verde','armazenamento','64 GB','condicao','seminovo','bateria',83,'imei','350000000000010','preco_venda',2300,'situacao','disponivel','custo',1600),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 11','cor','Preto','armazenamento','64 GB','condicao','seminovo','bateria',82,'imei','350000000000011','preco_venda',1650,'situacao','disponivel','custo',1150),
    jsonb_build_object('tipo','aparelho','marca','Apple','modelo','iPhone 15','cor','Azul','armazenamento','128 GB','condicao','novo','imei','350000000000012','preco_venda',5200,'situacao','disponivel','custo',4300),
    jsonb_build_object('tipo','aparelho','marca','Samsung','modelo','Galaxy S23','cor','Preto','armazenamento','256 GB','condicao','seminovo','bateria',90,'imei','350000000000013','preco_venda',3100,'situacao','disponivel','custo',2300),
    jsonb_build_object('tipo','aparelho','marca','Samsung','modelo','Galaxy S23','cor','Creme','armazenamento','256 GB','condicao','seminovo','bateria',93,'imei','350000000000014','preco_venda',3100,'situacao','disponivel','custo',2300),
    jsonb_build_object('tipo','aparelho','marca','Samsung','modelo','Galaxy S23','cor','Lilás','armazenamento','256 GB','condicao','seminovo','bateria',91,'imei','350000000000015','preco_venda',3100,'situacao','disponivel','custo',2300),
    jsonb_build_object('tipo','aparelho','marca','Samsung','modelo','Galaxy A54','cor','Verde menta','armazenamento','128 GB','condicao','novo','imei','350000000000016','preco_venda',1900,'situacao','disponivel','custo',1450),
    jsonb_build_object('tipo','aparelho','marca','Motorola','modelo','Moto G84','cor','Magenta','armazenamento','256 GB','condicao','novo','imei','350000000000017','preco_venda',1300,'situacao','disponivel','custo',900),
    jsonb_build_object('tipo','aparelho','marca','Motorola','modelo','Moto G84','cor','Azul marinho','armazenamento','256 GB','condicao','novo','imei','350000000000018','preco_venda',1300,'situacao','disponivel','custo',900)
  ));

  -- Estoque mínimo dos acessórios/peças (os que estão no limite aparecem em "Acabando no gancho")
  update estoque_itens set estoque_minimo = case nome
      when 'Película 3D iPhone 13' then 10
      when 'Capinha anti-impacto Galaxy A54' then 5
      when 'Bateria iPhone 11' then 3
      else 3 end
  where loja_id = v_loja;

  -- Vendas do mês: 3 iPhone 13 (o destaque), 1 iPhone 12, 1 Galaxy S23 e acessórios
  for r in select * from (values
      ('350000000000001', 1, 2900::numeric, 'pix'),
      ('350000000000002', 2, 2900::numeric, 'credito'),
      ('350000000000006', 3, 2850::numeric, 'pix'),
      ('350000000000008', 4, 2300::numeric, 'dinheiro'),
      ('350000000000013', 1, 3100::numeric, 'credito')
    ) as t(imei, cli, preco, forma)
  loop
    select id into v_ap from aparelhos where loja_id = v_loja and imei = r.imei;
    perform registrar_venda(
      v_cli[r.cli],
      jsonb_build_array(jsonb_build_object('tipo','aparelho','aparelho_id',v_ap,'preco',r.preco)),
      0,
      jsonb_build_array(jsonb_build_object('forma', r.forma, 'parcelas', case when r.forma = 'credito' then 10 end, 'valor', r.preco)),
      null);
  end loop;
  select id into v_item from estoque_itens where loja_id = v_loja and nome = 'Carregador 20W USB-C';
  perform registrar_venda(null,
    jsonb_build_array(jsonb_build_object('tipo','item','item_id',v_item,'quantidade',3,'preco',89)),
    0, jsonb_build_array(jsonb_build_object('forma','pix','parcelas',null,'valor',267)), null);

  -- Despesas do mês
  insert into despesas (loja_id, data, descricao, categoria, valor) values
    (v_loja, current_date - 5, 'Aluguel', 'fixa', 1800),
    (v_loja, current_date - 3, 'Internet', 'fixa', 120),
    (v_loja, current_date - 1, 'Material de limpeza', 'variavel', 64);

  -- OS na bancada, em etapas diferentes
  for r in select * from (values
      (1, 'Apple',    'iPhone 14',      'Tela quebrada depois de uma queda',  'pronto'),
      (2, 'Samsung',  'Galaxy A54',     'Não liga',                           'em_servico'),
      (3, 'Apple',    'iPhone 11',      'Bateria descarrega muito rápido',    'pronto'),
      (4, 'Motorola', 'Moto G84',       'Tela quebrada',                      'em_analise'),
      (2, 'Apple',    'iPhone 12 Pro',  'Face ID parou de funcionar',         'aberta')
    ) as t(cli, marca, modelo, defeito, etapa)
  loop
    insert into ordens_servico (loja_id, cliente_id, aparelho_tipo, marca, modelo, defeito_relatado)
    values (v_loja, v_cli[r.cli], 'celular', r.marca, r.modelo, r.defeito)
    returning id into v_os;
    if r.etapa = 'em_analise' then
      perform mudar_status_os(v_os, 'aberta', 'em_analise');
    elsif r.etapa in ('em_servico', 'pronto') then
      perform mudar_status_os(v_os, 'aberta', 'aprovado');
      perform mudar_status_os(v_os, 'aprovado', 'em_servico');
      if r.etapa = 'pronto' then
        perform mudar_status_os(v_os, 'em_servico', 'pronto');
      end if;
    end if;
  end loop;

  -- Volta a ser o administrador do banco para os retoques de data (só da loja de demonstração):
  execute 'reset role';
  -- alguns aparelhos "parados" há mais de 30 dias (aparecem com poeira na vitrine)
  update aparelhos set entrada_em = now() - interval '41 days' where loja_id = v_loja and imei = '350000000000003';
  update aparelhos set entrada_em = now() - interval '33 days' where loja_id = v_loja and imei = '350000000000010';
  update aparelhos set entrada_em = now() - interval '52 days' where loja_id = v_loja and imei in ('350000000000017', '350000000000018');
  -- vendas espalhadas pelos dias do mês (sem sair do mês atual)
  i := 0;
  for v_venda in select id from vendas where loja_id = v_loja order by criado_em loop
    update vendas set criado_em = greatest(date_trunc('month', now()), now() - make_interval(days => i * 2 + 1))
    where id = v_venda;
    i := i + 1;
  end loop;

  raise notice 'Loja Demonstração pronta.';
end $$;
