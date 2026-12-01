import {Megaphone} from 'lucide-react';
import {announcementsApi} from '../lib/api';
import ResourcePage from '../components/ResourcePage';

const badge=s=><span className={`status ${s==='Published'?'status-green':'status-gray'}`}>{s}</span>;

// Staff page for announcements. Only "Published" ones appear on the public portal.
export default function Announcements(){return <ResourcePage
  title="Announcements"
  subtitle="Published announcements appear on the public portal"
  resource="announcements"
  icon={Megaphone}
  api={announcementsApi}
  searchKeys={['title','body','status']}
  fields={[
    {key:'title',label:'Title'},
    {key:'status',label:'Status',type:'select',default:'Draft',options:['Draft','Published']},
    {key:'body',label:'Message',type:'textarea'},
  ]}
  columns={[
    {key:'title',label:'Title'},
    {key:'status',label:'Status',render:r=>badge(r.status)},
    {key:'publishedAt',label:'Published',render:r=>r.publishedAt?new Date(r.publishedAt).toLocaleString():'—'},
    {key:'author',label:'Author',render:r=>r.author?.name||'—'},
  ]}
/>}