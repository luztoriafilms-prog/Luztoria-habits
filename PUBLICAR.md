# Cómo publicar Luztoria en GitHub Pages

**Tu app:** https://luztoriafilms-prog.github.io/Luztoria-habits/  
**Repositorio:** https://github.com/luztoriafilms-prog/Luztoria-habits

La app no tiene servidor: GitHub solo entrega los archivos. Tus datos nunca
salen de tu celular o tu computadora.

## La primera vez

1. Creá una cuenta en github.com (si no tenés) y un repositorio nuevo.
   - Nombre sugerido: `luztoria`. Cualquier nombre funciona.
   - Con la cuenta gratis, GitHub Pages pide que el repositorio sea **público**.
     Eso solo deja ver el código de la app, nunca tus datos.
2. En el repositorio: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**.
3. Subí esta carpeta (`habitos`) al repositorio, en la rama `main`. Desde
   PowerShell, dentro de la carpeta:

   ```
   git init -b main
   git add .
   git commit -m "Luztoria"
   git remote add origin https://github.com/TU-USUARIO/luztoria.git
   git push -u origin main
   ```

4. En la pestaña **Actions** vas a ver "Publicar en GitHub Pages". Cuando
   termine (unos 2 minutos), la app queda en
   `https://TU-USUARIO.github.io/luztoria/`.

## Instalarla

- **Android (Chrome):** abrí la dirección → menú ⋮ → **Agregar a pantalla
  principal** → Instalar.
- **Windows (Chrome o Edge):** abrí la dirección → ícono de instalar en la
  barra de direcciones (o menú → Instalar Luztoria).

Después de abrirla una vez, funciona sin internet.

## Cada vez que haya cambios

```
git add .
git commit -m "Cambios"
git push
```

La app instalada muestra **"Hay una versión nueva de Luztoria"** con un botón
Actualizar. Tus datos no se tocan al actualizar.

## Pasar datos entre la computadora y el celular

En el dispositivo con los cambios: **Ajustes → Enviar a mi otro dispositivo**
(o Descargar respaldo). En el otro: **Ajustes → Elegir archivo de respaldo →
Importar y fusionar**. De cada cosa queda la versión más reciente.

## Probarla en tu compu antes de publicar

```
npm run build
node scripts/serve-pages.mjs
```

y abrí http://localhost:4173/luztoria/
