# Radioterapia Flujo Digital - MVP

Plataforma web inicial, funcional y escalable para digitalizar fichas clínicas de radioterapia, reemplazando el flujo en papel por una ficha digital con roles, etapas, aprobación y trazabilidad.

> **Importante:** esta versión es un MVP funcional para prototipo, validación interna y desarrollo. No debe usarse con datos reales de pacientes sin revisión formal de seguridad, privacidad, respaldos, infraestructura, cumplimiento normativo y autorización institucional.

## Tecnologías usadas

- **Frontend:** React + Vite
- **Backend:** Node.js + Express
- **Base de datos:** SQLite local
- **Autenticación:** JWT
- **Contraseñas:** bcryptjs
- **Auditoría:** historial de acciones por paciente, etapa y usuario

Todo es gratuito y se puede ejecutar localmente en VS Code.

---

## Requisitos

Instalar previamente:

- Node.js 20 o superior
- npm
- Visual Studio Code

---

## Cómo ejecutar en VS Code

### 1. Abrir la carpeta

Abre esta carpeta completa en VS Code:

```bash
radioterapia-flujo-digital
```

### 2. Instalar dependencias

Desde la terminal en la raíz del proyecto:

```bash
npm run install:all
```

También puedes instalar manualmente:

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 3. Configurar backend

Copia el archivo de ejemplo:

```bash
cd backend
cp .env.example .env
```

En Windows PowerShell:

```powershell
cd backend
copy .env.example .env
```

Puedes dejar los valores por defecto para probar localmente.

### 4. Ejecutar backend y frontend

Desde la raíz:

```bash
npm run dev
```

O en dos terminales separadas:

```bash
cd backend
npm run dev
```

```bash
cd frontend
npm run dev
```

### 5. Abrir la aplicación

Frontend:

```text
http://localhost:5173
```

Backend API:

```text
http://localhost:4000/api/health
```

---

## Usuarios demo

La base de datos se crea automáticamente al iniciar el backend por primera vez.

| Rol | Usuario | Contraseña |
|---|---|---|
| Administrador | admin@hospital.local | Admin123! |
| Médico | medico@hospital.local | Medico123! |
| Físico médico | fisico@hospital.local | Fisico123! |
| Tecnólogo médico | tec@hospital.local | Tecno123! |
| Enfermería | enfermeria@hospital.local | Enfermeria123! |
| Administrativo | administrativo@hospital.local | Administ123! |

---

## Flujo clínico demo incluido

1. Ingreso administrativo del paciente
2. Evaluación médica inicial
3. Simulación
4. Contorneo
5. Planificación dosimétrica
6. Revisión física médica
7. Aprobación médica del plan
8. Inicio de tratamiento
9. Finalización del proceso

Cada etapa tiene un rol responsable y requisitos configurables.

---

## Funcionalidades implementadas

- Login con JWT.
- Usuarios con roles.
- Panel de usuarios para administrador.
- Gestión de pacientes.
- Ficha digital por paciente.
- Etapas clínicas configurables.
- Requisitos por etapa con checkbox, texto, textarea o select.
- Aprobación, observación y rechazo por etapa.
- Validación de requisitos obligatorios antes de aprobar.
- Avance automático a la siguiente etapa.
- Dashboard con filtros.
- Historial de trazabilidad.
- Panel de administración para agregar etapas y requisitos.
- Interfaz responsive simple para computadores y tablets.

---

## Estructura del proyecto

```text
radioterapia-flujo-digital/
├── backend/
│   ├── src/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── utils/
│   │   ├── db.js
│   │   └── server.js
│   ├── data/
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
└── README.md
```

---

## Notas para escalar posteriormente

Para una versión institucional real se recomienda agregar:

- PostgreSQL en vez de SQLite.
- HTTPS obligatorio.
- Integración con directorio institucional o SSO.
- Políticas de contraseña robustas.
- Doble factor de autenticación.
- Gestión de sesiones y expiración avanzada.
- Backups automáticos.
- Control de acceso más granular por permisos.
- Registro de IP, navegador y dispositivo en auditoría.
- Firma electrónica avanzada o mecanismo de firma validado por normativa local.
- Cifrado de datos sensibles.
- Ambientes separados: desarrollo, pruebas y producción.
- Revisión legal, clínica y de ciberseguridad antes de usar datos reales.

---

## Eliminar base de datos de prueba

La base queda en:

```text
backend/data/radioterapia.sqlite
```

Para reiniciar todo, detén el backend y elimina ese archivo. Al volver a iniciar, se recreará con datos demo.
