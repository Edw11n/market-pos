use sqlx::Row;
use crate::app_state::AppState;
use crate::turnos::models::{
    AbrirTurnoInput, CerrarTurnoInput, MovimientoCaja, MovimientoCajaInput, ResumenCierre, Turno,
};

/// Verifica si existe un turno con estado 'abierto'. Retorna el más reciente o None.
#[tauri::command]
pub async fn verificar_turno_activo(
    state: tauri::State<'_, AppState>,
) -> Result<Option<Turno>, String> {
    sqlx::query_as::<_, Turno>(
        "SELECT id, usuario_nombre, fecha_apertura, fecha_cierre,
                monto_apertura, monto_cierre_esperado, monto_cierre_real,
                diferencia, estado
         FROM turnos
         WHERE estado = 'abierto'
         ORDER BY id DESC
         LIMIT 1;",
    )
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error al verificar turno activo: {}", e))
}

/// Abre un nuevo turno de caja. Falla si ya existe uno abierto.
#[tauri::command]
pub async fn abrir_turno(
    input: AbrirTurnoInput,
    state: tauri::State<'_, AppState>,
) -> Result<Turno, String> {
    // Verificar que no haya turno abierto antes de crear uno nuevo
    let turno_activo = sqlx::query_as::<_, Turno>(
        "SELECT id, usuario_nombre, fecha_apertura, fecha_cierre,
                monto_apertura, monto_cierre_esperado, monto_cierre_real,
                diferencia, estado
         FROM turnos
         WHERE estado = 'abierto'
         ORDER BY id DESC
         LIMIT 1;",
    )
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error al verificar turnos existentes: {}", e))?;

    if let Some(turno) = turno_activo {
        return Err(format!(
            "Ya existe un turno abierto (ID: {}) para el cajero '{}' desde {}. Ciérrelo antes de abrir uno nuevo.",
            turno.id, turno.usuario_nombre, turno.fecha_apertura
        ));
    }

    // Insertar el nuevo turno
    let resultado = sqlx::query(
        "INSERT INTO turnos (usuario_nombre, monto_apertura, estado)
         VALUES (?1, ?2, 'abierto');",
    )
    .bind(&input.usuario_nombre)
    .bind(input.monto_apertura)
    .execute(&state.db_pool)
    .await
    .map_err(|e| format!("Error al abrir turno: {}", e))?;

    let nuevo_id = resultado.last_insert_rowid();

    // Retornar el turno recién creado
    sqlx::query_as::<_, Turno>(
        "SELECT id, usuario_nombre, fecha_apertura, fecha_cierre,
                monto_apertura, monto_cierre_esperado, monto_cierre_real,
                diferencia, estado
         FROM turnos
         WHERE id = ?1;",
    )
    .bind(nuevo_id)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| format!("Error al recuperar turno recién creado (ID {}): {}", nuevo_id, e))
}

/// Cierra el turno indicado, calcula el resumen financiero y persiste los resultados.
#[tauri::command]
pub async fn cerrar_turno(
    input: CerrarTurnoInput,
    state: tauri::State<'_, AppState>,
) -> Result<ResumenCierre, String> {
    // Obtener datos del turno
    let turno = sqlx::query_as::<_, Turno>(
        "SELECT id, usuario_nombre, fecha_apertura, fecha_cierre,
                monto_apertura, monto_cierre_esperado, monto_cierre_real,
                diferencia, estado
         FROM turnos WHERE id = ?1;",
    )
    .bind(input.turno_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error al buscar turno: {}", e))?
    .ok_or_else(|| format!("No se encontró el turno con ID {}", input.turno_id))?;

    if turno.estado != "abierto" {
        return Err(format!(
            "El turno ID {} ya está cerrado (estado: '{}'). No puede cerrarse de nuevo.",
            input.turno_id, turno.estado
        ));
    }

    // ── Calcular totales de ventas por método de pago ────────────────────────
    let row_ventas = sqlx::query(
        "SELECT
            COALESCE(SUM(CASE WHEN metodo_pago = 'efectivo'      THEN total ELSE 0 END), 0.0) AS total_efectivo,
            COALESCE(SUM(CASE WHEN metodo_pago = 'transferencia' THEN total ELSE 0 END), 0.0) AS total_transferencia,
            COALESCE(SUM(total), 0.0) AS total_general
         FROM ventas
         WHERE turno_id = ?1;",
    )
    .bind(input.turno_id)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| format!("Error al calcular ventas del turno: {}", e))?;

    let total_ventas_efectivo: f64 = row_ventas.try_get("total_efectivo").unwrap_or(0.0);
    let total_ventas_transferencia: f64 = row_ventas.try_get("total_transferencia").unwrap_or(0.0);
    let total_ventas_general: f64 = row_ventas.try_get("total_general").unwrap_or(0.0);

    // ── Calcular entradas y salidas de movimientos de caja ───────────────────
    let row_movimientos = sqlx::query(
        "SELECT
            COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN monto ELSE 0 END), 0.0) AS total_entradas,
            COALESCE(SUM(CASE WHEN tipo = 'salida'  THEN monto ELSE 0 END), 0.0) AS total_salidas
         FROM movimientos_caja
         WHERE turno_id = ?1;",
    )
    .bind(input.turno_id)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| format!("Error al calcular movimientos de caja: {}", e))?;

    let total_entradas_caja: f64 = row_movimientos.try_get("total_entradas").unwrap_or(0.0);
    let total_salidas_caja: f64 = row_movimientos.try_get("total_salidas").unwrap_or(0.0);

    // ── Calcular cierre esperado y diferencia ────────────────────────────────
    // Solo el efectivo impacta la caja física
    let monto_cierre_esperado =
        turno.monto_apertura + total_ventas_efectivo + total_entradas_caja - total_salidas_caja;
    let diferencia = input.monto_cierre_real - monto_cierre_esperado;

    // ── Persistir cierre del turno ───────────────────────────────────────────
    sqlx::query(
        "UPDATE turnos
         SET fecha_cierre          = datetime('now','localtime'),
             monto_cierre_esperado = ?1,
             monto_cierre_real     = ?2,
             diferencia            = ?3,
             estado                = 'cerrado'
         WHERE id = ?4;",
    )
    .bind(monto_cierre_esperado)
    .bind(input.monto_cierre_real)
    .bind(diferencia)
    .bind(input.turno_id)
    .execute(&state.db_pool)
    .await
    .map_err(|e| format!("Error al actualizar turno al cerrarlo: {}", e))?;

    Ok(ResumenCierre {
        turno_id: turno.id,
        usuario_nombre: turno.usuario_nombre,
        fecha_apertura: turno.fecha_apertura,
        monto_apertura: turno.monto_apertura,
        total_ventas_efectivo,
        total_ventas_transferencia,
        total_ventas_general,
        total_entradas_caja,
        total_salidas_caja,
        monto_cierre_esperado,
        monto_cierre_real: input.monto_cierre_real,
        diferencia,
    })
}

/// Registra un movimiento de entrada o salida de efectivo en caja durante un turno.
#[tauri::command]
pub async fn registrar_movimiento_caja(
    input: MovimientoCajaInput,
    state: tauri::State<'_, AppState>,
) -> Result<MovimientoCaja, String> {
    // Validar que el tipo sea correcto
    if input.tipo != "entrada" && input.tipo != "salida" {
        return Err(format!(
            "Tipo de movimiento inválido: '{}'. Use 'entrada' o 'salida'.",
            input.tipo
        ));
    }

    // Verificar que el turno existe y está abierto
    let turno_estado: Option<String> = sqlx::query_scalar(
        "SELECT estado FROM turnos WHERE id = ?1;",
    )
    .bind(input.turno_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| format!("Error al verificar turno: {}", e))?;

    match turno_estado.as_deref() {
        Some("abierto") => {}
        Some(estado) => {
            return Err(format!(
                "No se puede registrar movimiento: el turno ID {} está '{}'.",
                input.turno_id, estado
            ));
        }
        None => {
            return Err(format!("No existe el turno con ID {}.", input.turno_id));
        }
    }

    // Insertar el movimiento
    let resultado = sqlx::query(
        "INSERT INTO movimientos_caja (turno_id, tipo, monto, motivo)
         VALUES (?1, ?2, ?3, ?4);",
    )
    .bind(input.turno_id)
    .bind(&input.tipo)
    .bind(input.monto)
    .bind(&input.motivo)
    .execute(&state.db_pool)
    .await
    .map_err(|e| format!("Error al registrar movimiento de caja: {}", e))?;

    let nuevo_id = resultado.last_insert_rowid();

    // Retornar el registro creado
    sqlx::query_as::<_, MovimientoCaja>(
        "SELECT id, turno_id, tipo, monto, motivo, fecha
         FROM movimientos_caja
         WHERE id = ?1;",
    )
    .bind(nuevo_id)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| format!("Error al recuperar movimiento recién creado (ID {}): {}", nuevo_id, e))
}

/// Lista todos los movimientos de caja de un turno específico.
#[tauri::command]
pub async fn obtener_movimientos_turno(
    turno_id: i64,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<MovimientoCaja>, String> {
    sqlx::query_as::<_, MovimientoCaja>(
        "SELECT id, turno_id, tipo, monto, motivo, fecha
         FROM movimientos_caja
         WHERE turno_id = ?1
         ORDER BY fecha ASC;",
    )
    .bind(turno_id)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Error al obtener movimientos del turno {}: {}", turno_id, e))
}
