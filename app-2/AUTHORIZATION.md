# Initial API authorization decision record

`backend/services/AuthorizationService.php` is the single phase 0–1 policy
boundary. It resolves the existing Bearer token through `AuthController`, loads
the linked employee role, and returns HTTP 401 for missing/invalid credentials
or HTTP 403 for a role not present in the action matrix. `BaseApiController`
applies it to REST and custom actions before controller code runs; CORS OPTIONS
and the public health/login endpoints remain public.

The matrix is transferred from the frontend role policy: management (`director`,
`deputy_director`, `head_manager`, `object_manager`, `admin`) owns structural
mutations; contributors may read their visible sections and contribute to tasks,
comments, files, and chat. `agent` can read/create leads and view projects but
cannot mutate project structure. Notifications are available to authenticated
users because their existing handlers scope records to the current user.

Visibility remains role-wide for this phase. No assignment-only filtering or
destructive schema migration was introduced. Future per-employee/entity grants
belong in `AuthorizationService` (or a policy it delegates to), not controllers.

## Price list positions created from a commercial proposal

`POST /api/catalog-price-item/save-from-cp` is guarded by the `save-from-cp`
operation of the `catalog-price-item` resource. It uses `CP_FORMERS` (the same
roles as `project.update`: `director`, `deputy_director`, `head_manager`,
`object_manager`, `admin`), because a CP author already needs project update
rights to store the generated proposal. Contributors such as `engineer` or
`tender_specialist` receive HTTP 403 even though they may read the published
catalog.

The ordinary REST `create`/`update`/`delete` actions of `catalog-price-item`
stay limited to `CATALOG_MANAGERS` (`director`, `admin`), so the new operation is
the only widened write path and it can only create a `price-from-cp` row or
correct the row named by an explicit `id`.
