import { permanentRedirect } from 'next/navigation';

/** The overview moved to /admin; old bookmarks land there. */
export default function DashboardRedirect() {
  permanentRedirect('/admin');
}
