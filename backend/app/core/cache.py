from concurrent.futures import ThreadPoolExecutor
import threading
import time
from typing import Any, Callable, TypeVar

T = TypeVar("T")

DEFAULT_TTL_SECONDS = 45.0

_lock = threading.Lock()
_data_cache: dict[tuple[int, str], tuple[float, Any]] = {}
_auth_cache: dict[str, tuple[float, Any]] = {}


def cached_call(
    supabase: Any,
    key: str,
    loader: Callable[[], T],
    ttl_seconds: float = DEFAULT_TTL_SECONDS,
) -> T:
    """Return cached result scoped by supabase client instance, or compute and store."""
    cache_key = (id(supabase), key)
    now = time.monotonic()

    with _lock:
        entry = _data_cache.get(cache_key)
        if entry is not None and entry[0] > now:
            return entry[1]

    value = loader()

    with _lock:
        _data_cache[cache_key] = (time.monotonic() + ttl_seconds, value)
    return value


def clear_data_cache(
    supabase: Any | None = None,
    kitchen_id: str | None = None,
) -> None:
    """Invalidate cached read-only results, optionally scoped to a single kitchen."""
    prefix = f"k:{kitchen_id}:" if kitchen_id else None
    with _lock:
        if supabase is None and prefix is None:
            _data_cache.clear()
        else:
            target_id = id(supabase) if supabase is not None else None
            keys_to_delete = [
                k
                for k in _data_cache
                if (target_id is None or k[0] == target_id)
                and (prefix is None or k[1].startswith(prefix))
            ]
            for k in keys_to_delete:
                _data_cache.pop(k, None)


def get_cached_auth_user(token_hash: str) -> Any | None:
    now = time.monotonic()
    with _lock:
        entry = _auth_cache.get(token_hash)
        if entry is not None and entry[0] > now:
            return entry[1]
        if entry is not None:
            _auth_cache.pop(token_hash, None)
    return None


def set_cached_auth_user(
    token_hash: str, user: Any, ttl_seconds: float = DEFAULT_TTL_SECONDS
) -> None:
    with _lock:
        _auth_cache[token_hash] = (time.monotonic() + ttl_seconds, user)


def clear_auth_cache() -> None:
    with _lock:
        _auth_cache.clear()


def run_concurrently(tasks: dict[str, Callable[[], Any]]) -> dict[str, Any]:
    """Execute independent I/O tasks concurrently and return {name: result}."""
    if not tasks:
        return {}
    if len(tasks) == 1:
        name, fn = next(iter(tasks.items()))
        return {name: fn()}

    results: dict[str, Any] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(tasks))) as executor:
        futures = {name: executor.submit(fn) for name, fn in tasks.items()}
        for name, fut in futures.items():
            results[name] = fut.result()
    return results
