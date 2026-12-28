import { useEffect } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import Header from './Header'
import Footer from './Footer'
import AboutModal from './AboutModal'
import Lightbox from './Lightbox'

function Layout() {
  const location = useLocation()
  const navType = useNavigationType()

  // Scroll to top on navigation, keep position on history back/forward
  useEffect(() => {
    if (navType !== 'POP') window.scrollTo(0, 0)
  }, [location.pathname, navType])

  return (
    <div className="mx-auto flex min-h-screen w-full flex-col min-[1921px]:w-[80%]">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <AboutModal />
      <Lightbox />
    </div>
  )
}

export default Layout
