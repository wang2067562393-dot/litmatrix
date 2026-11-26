// Durable coordinator over the Function-backend DB adapter.
// Atomic claim = unique-key insertIfAbsent; fencing = conditional update on (holder, version).
const LEASE_MS = 30000;
const WAIT_MS = 600;
const MAX_WAITS = 25;

export function createCoordinator({ db, BackendError }) {
  const fail = (code, status) => { throw new BackendError(code, status); };
  const rows = result => { if (result.error) fail(result.error.code, result.error.status); return result.data; };
  const now = () => Date.now();
  const iso = t => new Date(t).toISOString();

  async function readRow(key) {
    const found = rows(await db.from('qca_locks').select('lock_key,holder,lease_until,record,version').eq('lock_key', key).limit(1));
    return found?.[0] ?? null;
  }

  return {
    async withLock(key, callback) {
      const holder = crypto.randomUUID();
      let version;
      const inserted = rows(await db.from('qca_locks').insertIfAbsent(
        { lock_key: key, holder, lease_until: iso(now() + LEASE_MS), record: null, version: 1 },
        { onConflict: 'lock_key' },
      ).select('lock_key,version'));
      if (inserted?.length) {
        version = inserted[0].version;
      } else {
        let acquired = false;
        for (let attempt = 0; attempt < MAX_WAITS; attempt++) {
          const row = await readRow(key);
          if (!row) break;
          if (row.lease_until && Date.parse(row.lease_until) > now()) {
            await new Promise(resolve => setTimeout(resolve, WAIT_MS));
            continue;
          }
          const taken = rows(await db.from('qca_locks')
            .update({ holder, lease_until: iso(now() + LEASE_MS), version: row.version + 1 })
            .eq('lock_key', key).eq('version', row.version).select('lock_key,version'));
          if (taken?.length) { version = taken[0].version; acquired = true; break; }
        }
        if (!acquired) {
          // One more insert attempt covers a row deleted between reads; otherwise stay pending.
          const retry = rows(await db.from('qca_locks').insertIfAbsent(
            { lock_key: key, holder, lease_until: iso(now() + LEASE_MS), record: null, version: 1 },
            { onConflict: 'lock_key' },
          ).select('lock_key,version'));
          if (!retry?.length) fail('ai_initialization_pending', 202);
          version = retry[0].version;
        }
      }

      const assertHeld = async () => {
        const row = await readRow(key);
        if (!row || row.holder !== holder || row.version !== version || Date.parse(row.lease_until) <= now()) {
          fail('ai_initialization_pending', 202);
        }
      };
      const lease = {
        async read() {
          await assertHeld();
          const row = await readRow(key);
          return row?.record ? JSON.parse(row.record) : null;
        },
        async write(value) {
          const updated = rows(await db.from('qca_locks')
            .update({ record: JSON.stringify(value), lease_until: iso(now() + LEASE_MS), version: version + 1 })
            .eq('lock_key', key).eq('holder', holder).eq('version', version).select('lock_key,version'));
          if (!updated?.length) fail('ai_initialization_pending', 202);
          version = updated[0].version;
        },
        assertHeld,
      };
      try {
        return await callback(lease);
      } finally {
        await db.from('qca_locks')
          .update({ holder: null, lease_until: iso(0) })
          .eq('lock_key', key).eq('holder', holder)
          .then(() => {}, () => {});
      }
    },
  };
}