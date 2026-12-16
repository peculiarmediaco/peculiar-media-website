const header = document.querySelector('.site-header');
const toggle = header?.querySelector('.nav-toggle');
const navigation = header?.querySelector('#site-navigation');

if (toggle && navigation) {
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  const setOpen = (open) => toggle.setAttribute('aria-expanded', String(open));

  toggle.addEventListener('click', () => setOpen(!isOpen()));

  header.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen() && toggle.getClientRects().length) {
      setOpen(false);
      toggle.focus();
    }
  });

  navigation.addEventListener('click', (event) => {
    if (event.target.closest('a') && isOpen()) {
      setOpen(false);
    }
  });

  header.setAttribute('data-menu-ready', '');
}
