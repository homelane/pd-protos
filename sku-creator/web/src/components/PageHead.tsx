import { useState } from 'react';

/** One header for a page: its title, one line on what it is for, its actions on the right, and the longer explanation
 *  behind "About this page", so the page opens on its numbers (PD, 17 Oct 2026: numbers and chips over paragraphs;
 *  22 Oct: "the UX just needs to be more intuitive and smarter"). Whether About is open is kept for each page. */
export function PageHead({ title, lede, about, badge, children }: {
  title: React.ReactNode; lede?: React.ReactNode; about?: React.ReactNode; badge?: React.ReactNode; children?: React.ReactNode;
}) {
  const key = `about:${typeof title === 'string' ? title : ''}`;
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  const toggle = () => { setOpen(!open); try { localStorage.setItem(key, open ? '0' : '1'); } catch { /* private window */ } };
  return (
    <div className="ph">
      <div className="ph-main">
        <div className="ph-title"><h1>{title}</h1>{badge}</div>
        {(lede || about) && (
          <p className="ph-lede">{lede}{about && <button className="ph-about-btn" onClick={toggle} aria-expanded={open}>{open ? 'Less' : 'About this page'}</button>}</p>
        )}
        {open && about && <div className="ph-about">{about}</div>}
      </div>
      {children && <div className="ph-actions">{children}</div>}
    </div>
  );
}
