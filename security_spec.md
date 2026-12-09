# Security Specification — OpoNavarra Studio Firestore

## 1. Data Invariants
1. **Default Deny**: Todo acceso a rutas no declaradas explícitamente (`/users/{userId}` y `/users/{userId}/topics/{topicId}`) queda denegado por defecto.
2. **Aislamiento de PII (Propietario único)**: El documento `/users/{userId}` contiene PII (`email`, `displayName`, `photoURL`) y solo puede ser leído (`get`), creado (`create`) o actualizado (`update`) por el propio usuario autenticado (`request.auth.uid == userId`) con correo verificado para escrituras. Queda prohibido listar la colección `/users`.
3. **Integridad Relacional (Master Gate)**: Todo documento en `/users/{userId}/topics/{topicId}` solo existe bajo un padre `/users/{userId}` válido cuyo `uid == request.auth.uid` y su campo `ownerId` coincide con `userId` y `request.auth.uid`.
4. **Inmutabilidad de Identidad y Tiempo**: `uid`, `email`, `ownerId` y `createdAt` son inmutables tras la creación. Todos los `createdAt` y `updatedAt` deben coincidir estrictamente con `request.time` (`serverTimestamp()`).
5. **List Queries Seguras**: `allow list` sobre `/users/{userId}/topics` exige explícitamente `resource.data.ownerId == request.auth.uid` además de `isOwner(userId)`.
6. **Guardas de Tamaño y Claves Estrictas**: Todos los IDs de ruta cumplen `^[a-zA-Z0-9_-]+$` (`<= 128` chars), todas las cadenas y listas tienen límite `.size()`, y no se permiten campos fantasma (`keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`).

## 2. The "Dirty Dozen" Payloads (Attack Vectors Expected -> PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Petición sin `request.auth` sobre `/users/userA` o `/users/userA/topics/tema-01`.
2. **Cross-User PII Snooping**: Usuario `userB` intentando `get` sobre `/users/userA`.
3. **Collection Enumeration (`list /users`)**: Usuario autenticado intentando listar todos los documentos de `/users`.
4. **Unverified Email Write**: Usuario con `email_verified == false` intentando crear o actualizar `/users/userA`.
5. **Identity Spoofing on Create**: Usuario `userB` creando `/users/userB` con `uid: "userA"` o `/users/userB/topics/tema-01` con `ownerId: "userA"`.
6. **Ghost / Shadow Field Injection**: Envío de un campo extra no permitido como `isAdmin: true` o `role: "superadmin"` en `/users/userA` o en un topic.
7. **Timestamp Forgery**: Envío de `createdAt` o `updatedAt` como fecha fija del cliente en lugar de `request.time`.
8. **Immutable Field Mutation**: Intento de modificar `uid`, `email`, `ownerId` o `createdAt` en una operación `update`.
9. **Path ID Poisoning**: Uso de un `topicId` o `userId` con caracteres inválidos o longitud > 128 (e.g., espacios, puntos, 1.5 KB string).
10. **Denial of Wallet / Giant Payload**: Envío de `body` > 120,000 caracteres o lista `normativa` > 30 elementos o `versions` > 5 elementos.
11. **Unscoped List Scraping on Topics**: Usuario `userB` intentando listar `/users/userA/topics` o consultando sin filtro propietario.
12. **Orphan Topic Write**: Intento de crear un tema en `/users/userA/topics/tema-99` cuando no existe el documento maestro `/users/userA`.
