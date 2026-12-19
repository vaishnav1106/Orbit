import './styles.css'

if (location.hash === '#mini') void import('./media/MiniPlayer')
else void import('./personal/store').then(async m => { await m.loadPersonal(); await import('./bootstrap') })
