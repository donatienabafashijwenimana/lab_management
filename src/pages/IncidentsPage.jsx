import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, MenuItem, TextField, Tooltip, Typography, useTheme,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { api } from '../api/client';
import { useStore } from '../store/useStore';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  computer_id: '',
  problem_category: 'Hardware Failure',
  description: '',
  incident_date: '',
  severity: 'Medium',
  status: 'Reported',
  assigned_technician: '',
  resolution_details: '',
};
const CATEGORIES = [
  'Hardware Failure',
  'Software Malfunction',
  'Network Connectivity',
  'Operating System Error',
  'Peripheral Device Failure',
];
const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Reported', 'Under Investigation', 'In Progress', 'Resolved', 'Closed'];

function localDateString() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function IncidentsPage() {
  const theme = useTheme();
  const { computers, currentUser } = useStore();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [viewIncident, setViewIncident] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const canManage = ['staff', 'admin'].includes(currentUser?.role);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setRows((await api.get('/incidents')).items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    setFormError('');
    try {
      if (form.id) await api.put(`/incidents/${form.id}`, form);
      else await api.post('/incidents', form);
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { field: 'computer_name', headerName: 'Computer', flex: 1, minWidth: 150 },
    { field: 'problem_category', headerName: 'Category', flex: 1, minWidth: 170 },
    { field: 'incident_date', headerName: 'Reported', width: 120 },
    {
      field: 'severity',
      headerName: 'Severity',
      width: 115,
      renderCell: ({ value }) => (
        <Chip size="small" label={value} color={value === 'Critical' || value === 'High' ? 'error' : value === 'Medium' ? 'warning' : 'default'} variant="outlined" />
      ),
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 165,
      renderCell: ({ value }) => (
        <Chip size="small" label={value} color={value === 'Resolved' || value === 'Closed' ? 'success' : 'warning'} variant="outlined" />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: canManage ? 115 : 55,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center">
          <Tooltip title="View report details">
            <IconButton size="small" aria-label={`View malfunction report ${row.id}`} onClick={() => setViewIncident(row)}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canManage && (
            <Button size="small" onClick={() => { setForm(row); setFormError(''); setOpen(true); }}>Update</Button>
          )}
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box className="page-header">
        <Box>
          <Typography className="page-title">Malfunction Reports</Typography>
          <Typography variant="body2" color="text.secondary">Report, investigate, and resolve computer incidents</Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => { setForm({ ...EMPTY_FORM, incident_date: localDateString() }); setFormError(''); setOpen(true); }}
        >
          Add New Report
        </Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Box className="data-grid-shell" sx={{ bgcolor: theme.palette.background.paper, borderColor: theme.palette.divider }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading}
          slots={{ toolbar: DataGridToolbar, noRowsOverlay: EmptyGridOverlay }}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          disableRowSelectionOnClick
        />
      </Box>

      <Dialog open={Boolean(viewIncident)} onClose={() => setViewIncident(null)} fullWidth maxWidth="sm">
        <DialogTitle>Malfunction Report Details</DialogTitle>
        <DialogContent dividers>
          {viewIncident && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {[
                ['ID', viewIncident.id],
                ['Computer', viewIncident.computer_name],
                ['Category', viewIncident.problem_category],
                ['Reported', viewIncident.incident_date],
                ['Severity', viewIncident.severity],
                ['Status', viewIncident.status],
                ['Assigned Technician', viewIncident.assigned_technician],
                ['Description', viewIncident.description],
                ['Resolution', viewIncident.resolution_details],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2">{value || '—'}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewIncident(null)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{form.id ? 'Update Incident' : 'Report a Malfunction'}</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Box className="form-grid">
            <TextField select required label="Computer" value={form.computer_id || ''} onChange={(event) => setForm({ ...form, computer_id: event.target.value })}>
              {computers.map((computer) => <MenuItem key={computer.id} value={computer.id}>{computer.name} · {computer.inventoryId}</MenuItem>)}
            </TextField>
            <TextField select required label="Problem Category" value={form.problem_category} onChange={(event) => setForm({ ...form, problem_category: event.target.value })}>
              {CATEGORIES.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}
            </TextField>
            <TextField select label="Severity" value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })}>
              {SEVERITIES.map((severity) => <MenuItem key={severity} value={severity}>{severity}</MenuItem>)}
            </TextField>
            <TextField required type="date" label="Incident Date" value={form.incident_date || ''} onChange={(event) => setForm({ ...form, incident_date: event.target.value })} InputLabelProps={{ shrink: true }} />
            <TextField className="form-grid-full" required multiline minRows={3} label="Problem Description" value={form.description || ''} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            {canManage && (
              <>
                <TextField select label="Incident Status" value={form.status || 'Reported'} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  {STATUSES.map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
                </TextField>
                <TextField label="Assigned Technician" value={form.assigned_technician || ''} onChange={(event) => setForm({ ...form, assigned_technician: event.target.value })} />
                <TextField className="form-grid-full" multiline minRows={2} label="Resolution Details" value={form.resolution_details || ''} onChange={(event) => setForm({ ...form, resolution_details: event.target.value })} />
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : form.id ? 'Save Update' : 'Submit Report'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
