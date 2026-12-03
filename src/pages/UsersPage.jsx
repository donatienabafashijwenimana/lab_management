import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, MenuItem, TextField, Tooltip, Typography, useTheme,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { api } from '../api/client';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = { full_name: '', email: '', password: '', role: 'student', is_active: 1 };
const ROLES = ['admin', 'staff', 'student'];

export default function UsersPage() {
  const theme = useTheme();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [viewUser, setViewUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteUser, setDeleteUser] = useState(null);
  const [activeChangeUser, setActiveChangeUser] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get('/users');
      setRows(data.items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadUsers(); }, []);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (user) => {
    setForm({ ...user, password: '' });
    setFormError('');
    setFormOpen(true);
  };

  const saveUser = async () => {
    setSaving(true);
    setFormError('');
    try {
      if (form.id) await api.put(`/users/${form.id}`, form);
      else await api.post('/users', form);
      setFormOpen(false);
      await loadUsers();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (user) => {
    try {
      await api.put(`/users/${user.id}`, { ...user, is_active: user.is_active ? 0 : 1 });
      setActiveChangeUser(null);
      await loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  const removeUser = async () => {
    try {
      await api.delete(`/users/${deleteUser.id}`);
      setDeleteUser(null);
      await loadUsers();
    } catch (err) {
      setError(err.message);
      setDeleteUser(null);
    }
  };

  const columns = [
    { field: 'full_name', headerName: 'Name', flex: 1, minWidth: 170 },
    { field: 'email', headerName: 'Email', flex: 1.2, minWidth: 210 },
    {
      field: 'role',
      headerName: 'Role',
      width: 120,
      renderCell: ({ value }) => (
        <Chip size="small" label={value} variant="outlined" sx={{ textTransform: 'capitalize' }} />
      ),
    },
    {
      field: 'is_active',
      headerName: 'Account',
      width: 120,
      renderCell: ({ value }) => (
        <Chip size="small" label={value ? 'Active' : 'Inactive'} color={value ? 'success' : 'default'} />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 190,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center">
          <Tooltip title="View user">
            <IconButton size="small" aria-label={`View ${row.full_name}`} onClick={() => setViewUser(row)}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Edit user">
            <IconButton size="small" aria-label={`Edit ${row.full_name}`} onClick={() => openEdit(row)}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button size="small" onClick={() => setActiveChangeUser(row)}>
            {row.is_active ? 'Deactivate' : 'Activate'}
          </Button>
          <Tooltip title="Delete user">
            <IconButton size="small" color="error" aria-label={`Delete ${row.full_name}`} onClick={() => setDeleteUser(row)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box className="page-header">
        <Box>
          <Typography className="page-title">Users</Typography>
          <Typography variant="body2" color="text.secondary">Manage accounts and access roles</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add New User</Button>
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
          sx={{ border: 0 }}
        />
      </Box>

      <Dialog open={formOpen} onClose={() => !saving && setFormOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{form.id ? 'Edit User' : 'Add New User'}</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Box className="form-grid">
            <TextField
              label="Full Name"
              required
              fullWidth
              value={form.full_name}
              onChange={(event) => setForm({ ...form, full_name: event.target.value })}
            />
            <TextField
              label="Email"
              type="email"
              required
              fullWidth
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <TextField
              label="Password"
              type="password"
              required={!form.id}
              fullWidth
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              helperText={form.id ? 'Leave blank to keep the current password' : 'At least 8 characters'}
            />
            <TextField
              select
              label="Role"
              required
              fullWidth
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value })}
            >
              {ROLES.map((role) => <MenuItem key={role} value={role}>{role}</MenuItem>)}
            </TextField>
            <TextField
              select
              label="Account Status"
              fullWidth
              value={Number(form.is_active)}
              onChange={(event) => setForm({ ...form, is_active: Number(event.target.value) })}
            >
              <MenuItem value={1}>Active</MenuItem>
              <MenuItem value={0}>Inactive</MenuItem>
            </TextField>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={saveUser} disabled={saving}>
            {saving ? 'Saving…' : 'Save User'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(viewUser)} onClose={() => setViewUser(null)} fullWidth maxWidth="xs">
        <DialogTitle>User Details</DialogTitle>
        <DialogContent dividers>
          {viewUser && (
            <Box className="detail-list">
              <Typography><strong>Name:</strong> {viewUser.full_name}</Typography>
              <Typography><strong>Email:</strong> {viewUser.email}</Typography>
              <Typography sx={{ textTransform: 'capitalize' }}><strong>Role:</strong> {viewUser.role}</Typography>
              <Typography><strong>Status:</strong> {viewUser.is_active ? 'Active' : 'Inactive'}</Typography>
              <Typography><strong>Created:</strong> {viewUser.created_at}</Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewUser(null)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteUser)} onClose={() => setDeleteUser(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete User?</DialogTitle>
        <DialogContent dividers>
          <Typography>
            Permanently delete {deleteUser?.full_name}&apos;s account? This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteUser(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={removeUser}>Delete User</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(activeChangeUser)} onClose={() => setActiveChangeUser(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{activeChangeUser?.is_active ? 'Deactivate Account?' : 'Activate Account?'}</DialogTitle>
        <DialogContent dividers>
          <Typography>
            {activeChangeUser?.is_active
              ? `Block ${activeChangeUser?.full_name} from signing in?`
              : `Allow ${activeChangeUser?.full_name} to sign in again?`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActiveChangeUser(null)}>Cancel</Button>
          <Button
            variant="contained"
            color={activeChangeUser?.is_active ? 'warning' : 'success'}
            onClick={() => toggleActive(activeChangeUser)}
          >
            {activeChangeUser?.is_active ? 'Deactivate' : 'Activate'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
