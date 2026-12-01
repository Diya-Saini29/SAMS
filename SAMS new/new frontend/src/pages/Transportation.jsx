import {Bus} from 'lucide-react';
import {flightsApi,transportApi} from '../lib/api';
import ResourcePage from '../components/ResourcePage';

// Flight picker options (instead of typing a raw database ID)
const loadFlights=async()=>{const r=await flightsApi.list();return (r.data.data||[]).map(f=>({value:f._id,label:`${f.flightNumber} — ${f.origin} → ${f.destination}`}))};

export default function Transportation(){return <ResourcePage title="Transportation" resource="transportation" icon={Bus} api={transportApi} searchKeys={['vehicleNumber','vehicleType','driverName','route','status']} fields={[{key:'vehicleNumber',label:'Vehicle Number'},{key:'vehicleType',label:'Vehicle Type',type:'select',options:['Cab','Shuttle']},{key:'driverName',label:'Driver Name'},{key:'route',label:'Route'},{key:'flight',label:'Flight',type:'select',loadOptions:loadFlights},{key:'scheduledTime',label:'Scheduled Time',type:'datetime-local'},{key:'status',label:'Status',type:'select',options:['Scheduled','In Transit','Completed','Cancelled']}]} columns={[{key:'vehicleNumber',label:'Vehicle'},{key:'vehicleType',label:'Type'},{key:'driverName',label:'Driver'},{key:'route',label:'Route'},{key:'flight',label:'Flight',render:r=>r.flight?.flightNumber||'—'},{key:'scheduledTime',label:'Scheduled',render:r=>new Date(r.scheduledTime).toLocaleString()},{key:'status',label:'Status'}]}/>}