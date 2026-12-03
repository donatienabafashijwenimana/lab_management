import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, MenuItem, TextField, Tooltip, Typography, useTheme,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import UpdateIcon from '@mui/icons-material/Update';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { api } from '../api/client';
import { useStore } from '../store/useStore';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  computer_id: '',
  software_name: '',
  version: '',
  category: 'General',
  license_type: 'Open Source',
  installation_date: '',
  license_expiry: '',
  status: 'Installed',
  technician: '',
};

const INSTALLATION_STATUSES = ['Installed', 'Needs Update', 'Uninstalled'];

export default function SoftwarePage() {
  const theme = useTheme();
  const { computers, currentUser } = useStore();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteInstallation, setDeleteInstallation] = useState(null);
  const [statusInstallation, setStatusInstallation] = useState(null);
  const [viewInstallation, setViewInstallation] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const canManage = ['staff', 'admin'].includes(currentUser?.role);
  const canUpdateStatus = currentUser?.role === 'admin';

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setRows((await api.get('/software')).items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, technician: currentUser?.name || '' });
    setFormError('');
    setOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setFormError('');
    try {
      if (form.id) await api.put(`/software/${form.id}`, form);
      else await api.post('/software', form);
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/software/${deleteInstallation.id}`);
      setDeleteInstallation(null);
      await load();
    } catch (err) {
      setError(err.message);
      setDeleteInstallation(null);
    }
  };

  const updateStatus = async (row, status) => {
    setUpdatingStatusId(row.id);
    setError('');
    try {
      const updated = await api.put(`/software/${row.id}`, { ...row, status });
      setRows((currentRows) => currentRows.map((currentRow) => (
        currentRow.id === row.id ? updated : currentRow
      )));
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const saveStatus = async () => {
    if (await updateStatus(statusInstallation, selectedStatus)) {
      setStatusInstallation(null);
    }
  };

  const columns = [
    { field: 'computer_name', headerName: 'Computer', flex: 1, minWidth: 150 },
    { field: 'software_name', headerName: 'Software', flex: 1, minWidth: 160 },
    {
      field: 'status',
      headerName: 'Status',
      width: 135,
      renderCell: ({ value }) => (
        <Chip size="small" label={value} color={value === 'Installed' ? 'success' : 'warning'} variant="outlined" />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: canManage ? (canUpdateStatus ? 165 : 130) : 55,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center" gap={0.5}>
          <Tooltip title="View software details">
            <IconButton
              size="small"
              aria-label={`View details for ${row.software_name}`}
              onClick={() => setViewInstallation(row)}
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canUpdateStatus && (
            <Tooltip title="Update software status">
              <IconButton
                size="small"
                color="primary"
                aria-label={`Update status for ${row.software_name}`}
                disabled={updatingStatusId !== null}
                onClick={() => {
                  setStatusInstallation(row);
                  setSelectedStatus(row.status);
                }}
              >
                <UpdateIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canManage && (
            <>
              <Tooltip title="Edit installation">
                <IconButton size="small" aria-label={`Edit ${row.software_name}`} onClick={() => { setForm(row); setFormError(''); setOpen(true); }}>
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Delete installation">
                <IconButton size="small" color="error" aria-label={`Delete ${row.software_name}`} onClick={() => setDeleteInstallation(row)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box className="page-header">
        <Box>
          <Typography className="page-title">Software</Typography>
          <Typography variant="body2" color="text.secondary">Installed applications and update status by computer</Typography>
        </Box>
        {canManage && <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add New Software</Button>}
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

      <Dialog open={Boolean(viewInstallation)} onClose={() => setViewInstallation(null)} fullWidth maxWidth="sm">
        <DialogTitle>Software Installation Details</DialogTitle>
        <DialogContent dividers>
          {viewInstallation && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {[
                ['Computer', viewInstallation.computer_name],
                ['Inventory ID', viewInstallation.inventory_id],
                ['Software', viewInstallation.software_name],
                ['Version', viewInstallation.version],
                ['Category', viewInstallation.category],
                ['License Type', viewInstallation.license_type],
                ['Installation Date', viewInstallation.installation_date],
                ['License Expiry', viewInstallation.license_expiry],
                ['Status', viewInstallation.status],
                ['Technician', viewInstallation.technician],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2">{value || '—'}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewInstallation(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{form.id ? 'Edit Software Installation' : 'Add Software Installation'}</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Box className="form-grid">
            <TextField select required label="Computer" value={form.computer_id || ''} onChange={(event) => setForm({ ...form, computer_id: event.target.value })}>
              {computers.map((computer) => <MenuItem key={computer.id} value={computer.id}>{computer.name} · {computer.inventoryId}</MenuItem>)}
            </TextField>
            <TextField required label="Software Name" value={form.software_name} onChange={(event) => setForm({ ...form, software_name: event.target.value })} />
            <TextField label="Version" value={form.version || ''} onChange={(event) => setForm({ ...form, version: event.target.value })} />
            <TextField label="Category" value={form.category || ''} onChange={(event) => setForm({ ...form, category: event.target.value })} />
            <TextField label="License Type" value={form.license_type || ''} onChange={(event) => setForm({ ...form, license_type: event.target.value })} />
            <TextField required label="Technician" value={form.technician || ''} onChange={(event) => setForm({ ...form, technician: event.target.value })} />
            <TextField select label="Installation Status" value={form.status || 'Installed'} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              {INSTALLATION_STATUSES.map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
            </TextField>
            <TextField required type="date" label="Installation Date" value={form.installation_date || ''} onChange={(event) => setForm({ ...form, installation_date: event.target.value })} InputLabelProps={{ shrink: true }} />
            <TextField type="date" label="License Expiry" value={form.license_expiry || ''} onChange={(event) => setForm({ ...form, license_expiry: event.target.value })} InputLabelProps={{ shrink: true }} />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save Installation'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(statusInstallation)}
        onClose={() => updatingStatusId === null && setStatusInstallation(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Update Software Status</DialogTitle>
        <DialogContent dividers>
          <TextField
            select
            fullWidth
            label="Installation Status"
            value={selectedStatus}
            onChange={(event) => setSelectedStatus(event.target.value)}
            sx={{ mt: 1 }}
          >
            {INSTALLATION_STATUSES.map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStatusInstallation(null)} disabled={updatingStatusId !== null}>Cancel</Button>
          <Button variant="contained" onClick={saveStatus} disabled={updatingStatusId !== null || selectedStatus === statusInstallation?.status}>
            {updatingStatusId !== null ? 'Saving…' : 'Save Status'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteInstallation)} onClose={() => setDeleteInstallation(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete Software Installation?</DialogTitle>
        <DialogContent dividers>
          <Typography>Remove {deleteInstallation?.software_name} from {deleteInstallation?.computer_name}?</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteInstallation(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={remove}>Delete Installation</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
