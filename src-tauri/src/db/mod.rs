use sqlx::sqlite::SqlitePool;
use std::fs::File;
use std::path::Path;

pub async fn inicializar_db() -> SqlitePool {
    let db_url = "sqlite:../minimercado.db";
    let db_path = "../minimercado.db";

    if !Path::new(db_path).exists() {
        File::create(db_path).expect("No se pudo crear el archivo de base de datos");
    }

    let pool = SqlitePool::connect(db_url)
        .await
        .expect("Error al conectar con SQLite");

    sqlx::query("PRAGMA foreign_keys = ON;")
        .execute(&pool)
        .await
        .expect("Error al activar foreign keys");

    // ─── 1. productos ────────────────────────────────────────────────────────
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS productos (
            id      INTEGER PRIMARY KEY AUTOINCREMENT,
            codigo  TEXT    NOT NULL UNIQUE,
            nombre  TEXT    NOT NULL,
            precio  REAL    NOT NULL,
            stock   INTEGER NOT NULL DEFAULT 0
        );",
    )
    .execute(&pool)
    .await
    .expect("Error al crear tabla productos");

    // Migración graceful: columna stock podría no existir en bases antiguas
    let _ = sqlx::query(
        "ALTER TABLE productos ADD COLUMN stock INTEGER NOT NULL DEFAULT 100;",
    )
    .execute(&pool)
    .await;

    // ─── 2. turnos ───────────────────────────────────────────────────────────
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS turnos (
            id                    INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario_nombre        TEXT    NOT NULL DEFAULT 'Cajero',
            fecha_apertura        TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
            fecha_cierre          TEXT,
            monto_apertura        REAL    NOT NULL DEFAULT 0.0,
            monto_cierre_esperado REAL,
            monto_cierre_real     REAL,
            diferencia            REAL,
            estado                TEXT    NOT NULL DEFAULT 'abierto'
        );",
    )
    .execute(&pool)
    .await
    .expect("Error al crear tabla turnos");

    // ─── 3. movimientos_caja ─────────────────────────────────────────────────
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS movimientos_caja (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            turno_id  INTEGER NOT NULL,
            tipo      TEXT    NOT NULL CHECK(tipo IN ('entrada','salida')),
            monto     REAL    NOT NULL,
            motivo    TEXT    NOT NULL,
            fecha     TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (turno_id) REFERENCES turnos(id) ON DELETE CASCADE
        );",
    )
    .execute(&pool)
    .await
    .expect("Error al crear tabla movimientos_caja");

    // ─── 4. ventas ───────────────────────────────────────────────────────────
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS ventas (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            fecha            TEXT    DEFAULT (datetime('now', 'localtime')),
            total            REAL    NOT NULL,
            turno_id         INTEGER DEFAULT 1,
            metodo_pago      TEXT    DEFAULT 'efectivo',
            monto_pagado     REAL    DEFAULT 0.0,
            cambio_entregado REAL    DEFAULT 0.0
        );",
    )
    .execute(&pool)
    .await
    .expect("Error al crear tabla ventas");

    // Migraciones graceful para columnas nuevas en ventas (bases de datos existentes)
    let _ = sqlx::query(
        "ALTER TABLE ventas ADD COLUMN turno_id INTEGER DEFAULT 1;",
    )
    .execute(&pool)
    .await;

    let _ = sqlx::query(
        "ALTER TABLE ventas ADD COLUMN metodo_pago TEXT DEFAULT 'efectivo';",
    )
    .execute(&pool)
    .await;

    let _ = sqlx::query(
        "ALTER TABLE ventas ADD COLUMN monto_pagado REAL DEFAULT 0.0;",
    )
    .execute(&pool)
    .await;

    let _ = sqlx::query(
        "ALTER TABLE ventas ADD COLUMN cambio_entregado REAL DEFAULT 0.0;",
    )
    .execute(&pool)
    .await;

    // ─── 5. venta_detalles ───────────────────────────────────────────────────
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS venta_detalles (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            venta_id        INTEGER NOT NULL,
            producto_id     INTEGER NOT NULL,
            cantidad        INTEGER NOT NULL,
            precio_unitario REAL    NOT NULL,
            subtotal        REAL    NOT NULL,
            FOREIGN KEY (venta_id)    REFERENCES ventas(id)   ON DELETE CASCADE,
            FOREIGN KEY (producto_id) REFERENCES productos(id)
        );",
    )
    .execute(&pool)
    .await
    .expect("Error al crear tabla venta_detalles");

    // ─── 6. kardex ───────────────────────────────────────────────────────────
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS kardex (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            producto_id      INTEGER NOT NULL,
            tipo_movimiento  TEXT    NOT NULL CHECK(tipo_movimiento IN (
                                 'entrada_compra','entrada_devolucion',
                                 'salida_venta','salida_ajuste'
                             )),
            cantidad         INTEGER NOT NULL,
            stock_anterior   INTEGER NOT NULL,
            stock_posterior  INTEGER NOT NULL,
            motivo           TEXT,
            referencia_id    INTEGER,
            fecha            TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (producto_id) REFERENCES productos(id)
        );",
    )
    .execute(&pool)
    .await
    .expect("Error al crear tabla kardex");

    // ─── 7. Semilla de datos ─────────────────────────────────────────────────
    let _ = sqlx::query(
        "INSERT OR IGNORE INTO productos (codigo, nombre, precio, stock)
         VALUES ('7701234567890', 'Arroz Diana 1KG Real de SQLite', 4800.0, 50);",
    )
    .execute(&pool)
    .await;

    // Migraciones Metodo 2: costo historico
    let _ = sqlx::query(
        "ALTER TABLE productos ADD COLUMN precio_compra REAL NOT NULL DEFAULT 0;",
    )
    .execute(&pool)
    .await;

    let _ = sqlx::query(
        "ALTER TABLE venta_detalles ADD COLUMN precio_compra_historico REAL NOT NULL DEFAULT 0;",
    )
    .execute(&pool)
    .await;

    pool
}
