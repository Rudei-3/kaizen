// The portal's API on Vercel. Same code and same Postgres as your own server.
import { apiHandler } from '../server/api.js';
import { makeEnv } from '../server/env.js';

export default apiHandler(makeEnv(process.env).env);
