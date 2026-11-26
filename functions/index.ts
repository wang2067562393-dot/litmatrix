import { createDatabaseClient, createSiteContext, errorResponse, BackendError } from './_qoder/backend.mjs';
import { createCloudAgentsClient } from './cloud-agents.mjs';
import { CLOUD_API_ORIGIN } from './config.mjs';
import { application } from './routes.mjs';

const cloud = createCloudAgentsClient({ origin: CLOUD_API_ORIGIN });
const handle = application({ db: createDatabaseClient(), cloud, BackendError });
Deno.serve(async request => {
  let context;
  try { context = createSiteContext(request); return await handle(context); }
  catch (error) { return errorResponse(error, context?.requestId); }
});