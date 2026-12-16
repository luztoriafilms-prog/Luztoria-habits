# Conectar el celular y la computadora

Lo que anotés en un dispositivo aparece en el otro. La copia viaja **cifrada** a un
repositorio **privado** de tu GitHub; sin tu clave no se puede leer.

## 1. Crear el repositorio privado (una vez)

1. Abrí https://github.com/new
2. Nombre: `luztoria-datos`
3. Marcá **Private** y **Create repository**. No hace falta agregar nada más.

## 2. Crear el permiso (una vez)

1. Abrí https://github.com/settings/personal-access-tokens/new
2. **Token name**: `Luztoria`
3. **Expiration**: hasta un año. Cuando venza, la app te avisa y pegás uno nuevo.
4. **Repository access** → *Only select repositories* → elegí **solo** `luztoria-datos`
5. **Permissions** → *Repository permissions* → **Contents** → *Read and write*
6. **Generate token** y copialo (empieza con `github_pat_`). GitHub lo muestra una sola vez.

No le pasés ese permiso a nadie.

## 3. Conectar el primer dispositivo

En Luztoria: **Ajustes → Celular y computadora → Conectar el primero**

- Repositorio: `luztoriafilms-prog/luztoria-datos`
- Permiso: el `github_pat_…`
- Clave: cuatro o cinco palabras al azar. Guardala en un lugar seguro: si la perdés, la
  copia de internet no se puede abrir (los datos de tus dispositivos siguen ahí).

## 4. Conectar el segundo

1. En el primero: **Código para el otro** y mandátelo a vos mismo.
2. En el segundo: **Ajustes → Tengo un código**, pegalo y escribí tu clave.

El código va cifrado con tu clave. No mandés la clave junto con el código.

## 5. PIN (opcional, en cada dispositivo)

**Ajustes → PIN para abrir**. Si lo olvidás, entrás con la clave de sincronización.

## Si algo falla

- **GitHub no aceptó el permiso**: venció o se copió mal. Creá otro y usá *Cambiar el permiso*.
- **Perdiste un dispositivo**: borrá el permiso en
  https://github.com/settings/personal-access-tokens y creá otro.
