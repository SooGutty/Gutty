import { TableClient, odata } from '@azure/data-tables';
import { AzureCliCredential, ManagedIdentityCredential } from '@azure/identity';

export const metrics = ['page_view', 'nav_services', 'nav_process', 'nav_about', 'nav_contact', 'contact_success', 'booking_click'];
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' });

export function reportingDate(date = new Date()) {
  const parts = Object.fromEntries(dateFormat.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function validRange(from, to) {
  const parse = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return NaN;
    const time = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
  };
  const start = parse(from);
  const end = parse(to);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 365 * 86400000;
}

export function createTableStore(client) {
  return {
    async increment(metric, date = reportingDate()) {
      const partitionKey = date.slice(0, 7);
      for (let attempt = 0; attempt < 5; attempt++) {
        const options = { abortSignal: AbortSignal.timeout(5000) };
        try {
          let entity;
          try {
            entity = await client.getEntity(partitionKey, date, options);
          } catch (error) {
            if (error.statusCode !== 404) throw error;
            await client.createEntity({ partitionKey, rowKey: date, [metric]: 1 }, options);
            return;
          }
          if (!entity.etag) throw new Error('Analytics entity has no ETag.');
          await client.updateEntity({ partitionKey, rowKey: date, [metric]: (entity[metric] || 0) + 1 }, 'Merge', { ...options, etag: entity.etag });
          return;
        } catch (error) {
          if (error.statusCode !== 409 && error.statusCode !== 412) throw error;
        }
      }
      throw new Error('Analytics counter update exceeded conflict retry limit.');
    },
    async query(from, to) {
      const result = [];
      let month = from.slice(0, 7);
      while (month <= to.slice(0, 7)) {
        const filter = odata`PartitionKey eq ${month} and RowKey ge ${from} and RowKey le ${to}`;
        for await (const entity of client.listEntities({ queryOptions: { filter }, abortSignal: AbortSignal.timeout(10000) })) {
          const counts = Object.fromEntries(metrics.map((metric) => [metric, Number(entity[metric] || 0)]));
          result.push({ date: entity.rowKey, ...counts });
        }
        const [year, value] = month.split('-').map(Number);
        month = value === 12 ? `${year + 1}-01` : `${year}-${String(value + 1).padStart(2, '0')}`;
      }
      return result.sort((a, b) => a.date.localeCompare(b.date));
    },
  };
}

export function configuredStore(env) {
  if (env.FIRST_PARTY_ANALYTICS_ENABLED !== 'true') return null;
  if (!env.ANALYTICS_TABLE_ENDPOINT || !env.ANALYTICS_TABLE_NAME) {
    console.error('First-party analytics is enabled but Table Storage configuration is missing.');
    return null;
  }
  const credential = env.ANALYTICS_LOCAL_AZURE_CLI === 'true' && !env.WEBSITE_INSTANCE_ID
    ? new AzureCliCredential()
    : new ManagedIdentityCredential();
  return createTableStore(new TableClient(env.ANALYTICS_TABLE_ENDPOINT, env.ANALYTICS_TABLE_NAME, credential, { retryOptions: { maxRetries: 0 } }));
}

export function createIngestionLimit() {
  let start = Date.now();
  let count = 0;
  let inFlight = 0;
  let warned = false;
  return {
    acquire() {
      if (Date.now() - start >= 60000) { start = Date.now(); count = 0; warned = false; }
      if (count >= 120 || inFlight >= 10) {
        if (!warned) console.warn('First-party analytics rate or concurrency limit reached.');
        warned = true;
        return false;
      }
      count++;
      inFlight++;
      return true;
    },
    release() { inFlight--; },
  };
}
