// Joining the Pro waiting list. The key is the project's publishable key and is meant to be public:
// the table takes new addresses from anyone and shows nothing back to anyone, so the key cannot be
// used to download the list. The messages come from the page, in its own language. Everything sits in
// one block so nothing here becomes a global the page's other scripts could trip over.
{
  const ENDPOINT = 'https://psesapmlbjukmdnxkcrv.supabase.co/rest/v1/waitlist';
  const PUBLISHABLE_KEY = 'sb_publishable_GDLkcWalNULyMfZBSd3g2w_-enOb8XP';

  const form = document.getElementById('waitlist');
  const said = document.getElementById('waitlist-said');
  const { lang, ok, already, bad } = form.dataset;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    // A person never sees the hidden field; a simple bot fills in everything it finds.
    if (form.leave_empty.value) return;
    const button = form.querySelector('button');
    button.disabled = true;
    said.textContent = '';
    try {
      // return=minimal matters: the table has no read access, so asking for the new row back would
      // fail even when the address was saved.
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ email: form.email.value.trim(), language: lang === 'ru' ? 'ru' : 'en' }),
      });
      if (response.ok) {
        said.textContent = ok;
        form.reset();
      } else if (response.status === 409) {
        said.textContent = already;
      } else {
        said.textContent = bad;
      }
    } catch {
      said.textContent = bad;
    } finally {
      button.disabled = false;
    }
  });
}
