# Version estatica para Vercel

Esta carpeta contiene la migracion del proyecto Django a una version 100% estatica:

- `index.html`
- `styles.css`
- `app.js`

## Como probar localmente

Abre `index.html` directamente en el navegador.

Tambien puedes servir la carpeta con Python:

```powershell
cd vercel-static
python -m http.server 5500
```

Luego abre:

```text
http://127.0.0.1:5500/
```

## Como subir a Vercel

Sube esta carpeta `vercel-static` como proyecto. No necesita backend, base de datos ni instalacion de dependencias.
