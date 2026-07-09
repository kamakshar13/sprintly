import { redirect } from 'next/navigation';

// Root path redirects to the board (middleware will redirect to /login if unauthenticated)
export default function Home() {
  redirect('/board');
}
