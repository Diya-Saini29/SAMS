import {ShieldCheck} from 'lucide-react';
import {usersApi} from '../lib/api';
import ResourcePage from '../components/ResourcePage';
import {ROLE_LABELS,DEPARTMENT_LABELS,DEPARTMENT_ROLES,roleLabel} from '../lib/roles';
import {useAuth} from '../context/AuthContext';

const deptOptions=Object.entries(DEPARTMENT_LABELS).map(([value,label])=>({value,label}));
const activeBadge=a=><span className={`status ${a?'status-green':'status-gray'}`}>{a?'Active':'Inactive'}</span>;

// Admin page: create staff/supervisor/admin accounts, change role/department, deactivate
export default function Users(){
  const{user}=useAuth();
  // Only a super admin can create other super admins
  const roleOptions=Object.entries(ROLE_LABELS).filter(([v])=>v!=='super_admin'||user?.role==='super_admin').map(([value,label])=>({value,label}));
  return <ResourcePage
    title="Users"
    subtitle="Accounts, roles and departments"
    resource="users"
    icon={ShieldCheck}
    api={usersApi}
    searchKeys={['name','email','role','department']}
    fields={[
      {key:'name',label:'Name'},
      {key:'email',label:'Email',type:'email',createOnly:true},
      {key:'password',label:'Password (min 6)',type:'password',createOnly:true},
      {key:'role',label:'Role',type:'select',options:roleOptions},
      {key:'department',label:'Department',type:'select',options:deptOptions,showIf:f=>DEPARTMENT_ROLES.includes(f.role)},
      {key:'active',label:'Status',type:'select',default:'true',options:[{value:'true',label:'Active'},{value:'false',label:'Inactive'}]},
    ]}
    columns={[
      {key:'name',label:'Name'},
      {key:'email',label:'Email'},
      {key:'role',label:'Role',render:r=>roleLabel(r.role)},
      {key:'department',label:'Department',render:r=>DEPARTMENT_LABELS[r.department]||'—'},
      {key:'active',label:'Status',render:r=>activeBadge(r.active)},
    ]}
  />
}