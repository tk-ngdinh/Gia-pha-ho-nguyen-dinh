// /pha-ky → /tin-tuc?muc=pha-ky (301)
import type { APIRoute } from 'astro';

import { legacyListRedirect } from '~/lib/legacy-redirects';

export const GET: APIRoute = ({ url }) => legacyListRedirect(url, 'pha-ky');
