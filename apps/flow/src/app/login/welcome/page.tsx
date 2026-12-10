import LoginWelcome from './LoginWelcome'
import '../Login.css'

export default async function LoginWelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string }>
}) {
  const { name = 'bem-vindo' } = await searchParams

  return <LoginWelcome name={name} />
}
