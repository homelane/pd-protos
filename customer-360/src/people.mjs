// The people of the platform. Frontline roles see only the customers they manage; central functions (leaders) ask across
// everyone but see no raw conversations or contact details; the admin sees everything and the audit log.
// Names are the initial-and-surname style Homebook's test homes use. The first sales champ, designer and project manager
// are the three who work journey 10 in Homebook, so that customer's episodes name the right people.
export const ROLES = {
  sales_champ: { label: 'Sales champ', level: 'working', frontline: true },
  designer: { label: 'Designer', level: 'working', frontline: true },
  project_manager: { label: 'Project manager', level: 'working', frontline: true },
  leader: { label: 'Central function', level: 'insight', frontline: false },
  admin: { label: 'Admin', level: 'full', frontline: false },
}
const P = (id, name, role, city, title) => ({ id, name, role, city, title: title || ROLES[role].label })
export const PEOPLE = [
  P('sc-01', 'R. Bhat', 'sales_champ', 'Bengaluru'), P('sc-02', 'V. Nair', 'sales_champ', 'Bengaluru'),
  P('sc-03', 'T. Menon', 'sales_champ', 'Bengaluru'), P('sc-04', 'J. Gowda', 'sales_champ', 'Bengaluru'),
  P('sc-05', 'K. Reddy', 'sales_champ', 'Hyderabad'), P('sc-06', 'L. Rao', 'sales_champ', 'Hyderabad'),
  P('sc-07', 'B. Yadav', 'sales_champ', 'Hyderabad'),
  P('sc-08', 'N. Kulkarni', 'sales_champ', 'Pune'), P('sc-09', 'A. Joshi', 'sales_champ', 'Pune'),
  P('sc-10', 'P. Iyer', 'sales_champ', 'Chennai'), P('sc-11', 'G. Raman', 'sales_champ', 'Chennai'),
  P('sc-12', 'S. Kapoor', 'sales_champ', 'Mumbai'), P('sc-13', 'F. Dsouza', 'sales_champ', 'Mumbai'),
  P('sc-14', 'M. Sharma', 'sales_champ', 'Delhi NCR'), P('sc-15', 'H. Bansal', 'sales_champ', 'Delhi NCR'),
  P('sc-16', 'C. Verma', 'sales_champ', 'Delhi NCR'),
  P('ds-01', 'A. Fernandes', 'designer', 'Bengaluru'), P('ds-02', 'F. Shetty', 'designer', 'Bengaluru'),
  P('ds-03', 'J. Varma', 'designer', 'Bengaluru'), P('ds-04', 'B. Chandra', 'designer', 'Hyderabad'),
  P('ds-05', 'I. Naidu', 'designer', 'Hyderabad'), P('ds-06', 'C. Deshmukh', 'designer', 'Pune'),
  P('ds-07', 'H. Patil', 'designer', 'Pune'), P('ds-08', 'E. Krishnan', 'designer', 'Chennai'),
  P('ds-09', 'G. Banerjee', 'designer', 'Mumbai'), P('ds-10', 'D. Malhotra', 'designer', 'Delhi NCR'),
  P('ds-11', 'K. Anand', 'designer', 'Delhi NCR'),
  P('pm-01', 'D. Pillai', 'project_manager', 'Bengaluru'), P('pm-02', 'Z. Hegde', 'project_manager', 'Bengaluru'),
  P('pm-03', 'U. Goud', 'project_manager', 'Hyderabad'), P('pm-04', 'O. Prasad', 'project_manager', 'Hyderabad'),
  P('pm-05', 'W. Pawar', 'project_manager', 'Pune'), P('pm-06', 'Y. Subramanian', 'project_manager', 'Chennai'),
  P('pm-07', 'Q. Mehta', 'project_manager', 'Mumbai'), P('pm-08', 'X. Saxena', 'project_manager', 'Delhi NCR'),
  P('ld-01', 'N. Warrier', 'leader', 'All cities', 'Head of Customer Experience'),
  P('ld-02', 'V. Anand', 'leader', 'All cities', 'Head of Design'),
  P('ld-03', 'H. Rastogi', 'leader', 'All cities', 'Head of Sales Excellence'),
  P('ad-01', 'Admin', 'admin', 'All cities', 'Platform admin'),
]
export const PERSON = Object.fromEntries(PEOPLE.map((p) => [p.id, p]))
export const CITIES = ['Bengaluru', 'Hyderabad', 'Pune', 'Chennai', 'Mumbai', 'Delhi NCR']
export const byCity = (role, city) => PEOPLE.filter((p) => p.role === role && p.city === city)
