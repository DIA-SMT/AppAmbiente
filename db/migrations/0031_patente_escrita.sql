-- ═══════════════════════════════════════════════════════════════════════
-- 0031 · La patente escrita a mano
--
-- La patente se elegía de una lista: con más de trescientos vehículos cargados
-- eso es bajar y bajar con el pulgar, y el camión que no estaba cargado no se
-- podía anotar. La Planta pidió poder escribirla, como ya se hace con la pila
-- (0030).
--
-- El formulario ahora la deja escribir y sugiere las que ya existen. Si lo
-- escrito coincide con una cargada —sin importar mayúsculas, espacios ni
-- guiones: «ab 123 cd» es AB123CD— viaja su id y no pasa nada nuevo. Si no
-- coincide con ninguna, viaja el texto y esta función la busca en la base (el
-- celular pudo tener la lista vieja) o la da de alta.
--
-- Va por una función definidora como las de vecinos, entidades y pilas: el
-- vigilador lee vehículos pero no los da de alta, y un insert directo con
-- RETURNING ni siquiera pasaría la seguridad por fila.
--
-- La que se da de alta queda de tipo «otro» y sin capacidad: eso lo sabe la
-- coordinación, no quien está en el portón. Sí queda a nombre de la empresa que
-- se eligió como procedencia, si vino una: es lo que hace que la próxima vez
-- aparezca entre las patentes de esa empresa.
-- ═══════════════════════════════════════════════════════════════════════

create or replace function app.vehiculo_por_patente(
  p_patente text,
  p_entidad uuid
) returns uuid
  language plpgsql security definer set search_path = public, app
as $$
declare
  v_norm    text := app.normalizar_patente(p_patente);
  -- Como la escribió, en mayúsculas y con los espacios de más afuera: «AB 123
  -- CD» se lee mejor en el listado que AB123CD, y la comparación va por la
  -- normalizada igual.
  v_patente text := upper(regexp_replace(trim(coalesce(p_patente, '')), '\s+', ' ', 'g'));
  v_id      uuid;
begin
  if app.uid() is null then
    raise exception 'Sin sesión' using errcode = 'insufficient_privilege';
  end if;
  -- Una patente argentina tiene seis o siete caracteres; un número de interno
  -- puede ser más corto. Menos de tres es un toque de más, no un vehículo.
  if length(v_norm) < 3 or length(v_norm) > 12 then
    raise exception 'La patente % no es válida', coalesce(p_patente, '')
      using errcode = 'check_violation';
  end if;

  select id into v_id from vehiculos where patente_norm = v_norm;
  if v_id is not null then
    return v_id;
  end if;

  insert into vehiculos (patente, tipo, entidad_id)
  values (
    v_patente,
    'otro',
    -- Solo si es una entidad de verdad: el id viene del celular.
    (select id from entidades where id = p_entidad)
  )
  on conflict (patente_norm) do nothing
  returning id into v_id;

  -- Otro celular la dio de alta en el mismo instante.
  if v_id is null then
    select id into v_id from vehiculos where patente_norm = v_norm;
  end if;

  return v_id;
end
$$;

revoke all on function app.vehiculo_por_patente(text, uuid) from public;
grant execute on function app.vehiculo_por_patente(text, uuid) to authenticated;
