-- ═══════════════════════════════════════════════════════════════════════
-- 0030 · La pila se escribe con su número
--
-- El ingreso de la Planta ofrecía solo las pilas en formación que la
-- coordinación había dado de alta, y en la Planta no están todos los números:
-- el camión descargaba en la 9 y la 9 no figuraba. Desde ahora el vigilador
-- escribe el número que ve en el cartel.
--
-- El vigilador no puede dar de alta pilas (pilas_administrar es solo admin), así
-- que la búsqueda y el alta van por una función definidora, igual que el vecino
-- y la entidad rápida: busca la pila por número y, si no existe, la abre en
-- formación con una nota para que la coordinación complete fechas y medidas.
--
-- El número se compara sin ceros a la izquierda ni prefijos: «9», «09», «P-09»
-- y «Pila 9» son la misma pila. Los códigos que crea el importador del
-- histórico son el número a secas, y así se crean acá.
--
-- Una pila despachada no recibe más material: su compost ya salió, y sumarle
-- un ingreso cambiaría de qué estaba hecho lo que se entregó. Los números de
-- los carteles se vuelven a usar, así que si la única pila con ese número ya
-- se despachó, se abre otra. Como el código «9» puede estar tomado por la
-- vieja, la nueva lleva el año: «9-2026». Para el número es la misma 9.
-- ═══════════════════════════════════════════════════════════════════════

create or replace function app.numero_de_pila(p_codigo text) returns integer
  language sql immutable
as $$
  select nullif(
    substring(trim(p_codigo) from '^(?:[Pp][Ii][Ll][Aa]\s*|[Pp]\s*-?\s*)?0*(\d{1,6})(?:\s*-\s*\d{4})?$'),
    ''
  )::integer
$$;

comment on function app.numero_de_pila(text) is
  'El número de una pila a partir de su código: «9», «09», «P-09», «Pila 9» y «9-2026» dan 9. Null si el código no es un número.';

create or replace function app.pila_por_numero(
  p_numero integer,
  p_sitio  uuid
) returns uuid
  language plpgsql security definer set search_path = public, app
as $$
declare
  v_id     uuid;
  v_codigo text;
begin
  if app.uid() is null then
    raise exception 'Sin sesión' using errcode = 'insufficient_privilege';
  end if;
  if p_numero is null or p_numero < 1 or p_numero > 9999 then
    raise exception 'Número de pila inválido: %', p_numero using errcode = 'check_violation';
  end if;
  -- Un vigilador anota pilas solo en su propio punto.
  if not app.es_admin() and p_sitio is distinct from app.sitio_id() then
    raise exception 'La pila no es de tu punto' using errcode = 'insufficient_privilege';
  end if;

  -- Si hay más de una con el mismo número, la del punto, activa y en
  -- formación es la que está recibiendo material. Las despachadas no cuentan.
  select id into v_id
    from pilas
   where app.numero_de_pila(codigo) = p_numero
     and estado <> 'despachada'
   order by (sitio_id = p_sitio) desc, activo desc, (estado = 'en_formacion') desc, creado_en desc
   limit 1;
  if v_id is not null then
    return v_id;
  end if;

  -- El número a secas, o con el año si lo tiene una pila ya despachada.
  v_codigo := p_numero::text;
  if exists (select 1 from pilas where codigo = v_codigo) then
    v_codigo := p_numero::text || '-' || extract(year from current_date)::int;
  end if;

  insert into pilas (codigo, sitio_id, estado, fecha_armado, notas)
  values (
    v_codigo, p_sitio, 'en_formacion', current_date,
    'La anotó un vigilador al registrar un ingreso: no estaba cargada. Revisar fecha de armado y medidas.'
  )
  on conflict (codigo) do nothing
  returning id into v_id;

  -- Otro ingreso la acaba de crear con el mismo código.
  if v_id is null then
    select id into v_id from pilas where codigo = v_codigo;
  end if;

  return v_id;
end
$$;

revoke all on function app.pila_por_numero(integer, uuid) from public;
grant execute on function app.pila_por_numero(integer, uuid) to authenticated;
