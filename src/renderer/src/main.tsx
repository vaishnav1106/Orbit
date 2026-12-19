import './styles.css'

if (location.hash === '#mini') void import('./media/MiniPlayer')
else void import('./bootstrap')
