import { Agent, setGlobalDispatcher } from 'undici';

// Both SDKs use Node fetch. A warm function can reuse sockets across turns,
// with independent pools per origin. Never share player sessions or meters.
setGlobalDispatcher(
  new Agent({
    connections: 12,
    keepAliveTimeout: 30_000,
    keepAliveMaxTimeout: 60_000,
    // Local AAAA lookups stall on the playtest Mac. Leave deployment DNS alone.
    connect: process.env.NODE_ENV === 'development' ? { family: 4 } : {},
  }),
);
