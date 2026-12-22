import { ArrowUpRight } from 'lucide-react';
import { contacts } from './contacts.js';
import './channel-links.css';

const icons = {
  Telegram: <path d="M2.1 10.6 20.5 3c1.4-.5 2 .3 1.7 1.9l-3.1 15c-.3 1.3-1 1.6-2.2.9L11 16.4c-.9-.7-.9-1.3-.1-2.1l6.5-6.2c.4-.4.1-.7-.4-.4L8.7 13c-.6.4-1.3.5-2 .3l-4.5-1.4c-1.2-.4-1.2-.9-.1-1.3Z"/>,
  MAX: <path fillRule="evenodd" d="M12 1.5a10.5 10.5 0 1 1-4.9 19.8c-1.1-.6-1.6-.3-3.3.2-.9.3-1.4-.1-1.3-1 .4-2.4.4-3.1-.3-5.3A10.5 10.5 0 0 1 12 1.5Zm0 5.2a5.3 5.3 0 0 0-5 7.1c.3.9.4 1.9.3 2.9.8-.1 1.5-.3 2.5.1A5.3 5.3 0 1 0 12 6.7Z"/>,
  ВКонтакте: <path fillRule="evenodd" d="M12 1C3 1 1 3 1 12s2 11 11 11 11-2 11-11S21 1 12 1Zm.8 16.2C7.2 17.2 4.1 13.4 4 7h2.8c.1 4.4 2 6.3 3.5 6.7V7h2.6v3.8c1.5-.2 3.1-1.9 3.6-3.8h2.7a7.4 7.4 0 0 1-3.4 4.8 7.8 7.8 0 0 1 4.1 5.4H17c-.6-2-2-3.5-4.1-3.7v3.7Z"/>,
};

function ChannelIcon({ name }) {
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true">
    {icons[name]}
  </svg>;
}

export default function ChannelLinks({ compact = false }) {
  return <div className={compact ? 'eft-channels is-compact' : 'eft-channels'} role="group" aria-label="ЭФТ в соцсетях">
    <div>
      <span className="eft-channels-label">ЭФТ в соцсетях</span>
      {!compact && <div className="eft-channels-title">Новые проекты и разборы планировок</div>}
    </div>
    <div className="eft-channel-buttons">
      {contacts.channels.map(({ name, url }) => (
        <a key={name} href={url} target="_blank" rel="noopener noreferrer"
          aria-label={`${name} — открыть страницу ЭФТ в новой вкладке`}>
          <ChannelIcon name={name} />{name}<ArrowUpRight size={16} aria-hidden="true" />
        </a>
      ))}
    </div>
  </div>;
}
