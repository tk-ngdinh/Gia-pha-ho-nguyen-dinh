// /van-tho → /tin-tuc?muc=van-tho (301)
import type { APIRoute } from 'astro';

import { legacyListRedirect } from '~/lib/legacy-redirects';

export const GET: APIRoute = ({ url }) => legacyListRedirect(url, 'van-tho');
