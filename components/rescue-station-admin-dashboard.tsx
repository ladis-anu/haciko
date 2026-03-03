'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import type { RescueStation, RescueStationRegion, RescueStationStatus } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type AdminStatusFilter = RescueStationStatus;

interface AdminResponse {
  regions: RescueStationRegion[];
  stations: RescueStation[];
}

interface StationFormState {
  address: string;
  coverage_area: string;
  cover_image_url: string;
  email: string;
  map_label: string;
  map_lat: string;
  map_lng: string;
  moderation_note: string;
  name: string;
  phone: string;
  photos_text: string;
  region_key: string;
  slug: string;
  source_region_label: string;
  source_url: string;
  station_type: string;
  status: RescueStationStatus;
  website_url: string;
}

interface PendingAction {
  stationId: number;
  type: 'delete' | 'reject';
}

const STATUS_ORDER: AdminStatusFilter[] = ['pending', 'approved', 'rejected'];

function stationToForm(station: RescueStation): StationFormState {
  return {
    address: station.address ?? '',
    coverage_area: station.coverage_area ?? '',
    cover_image_url: station.cover_image_url ?? '',
    email: station.email ?? '',
    map_label: station.map_label ?? '',
    map_lat: station.map_lat != null ? String(station.map_lat) : '',
    map_lng: station.map_lng != null ? String(station.map_lng) : '',
    moderation_note: station.moderation_note ?? '',
    name: station.name,
    phone: station.phone ?? '',
    photos_text: (station.photos ?? [])
      .map((photo) => [photo.image_url, photo.thumb_url ?? '', photo.alt ?? ''].join('|'))
      .join('\n'),
    region_key: station.region_key,
    slug: station.slug,
    source_region_label: station.source_region_label ?? '',
    source_url: station.source_url ?? '',
    station_type: station.station_type ?? '',
    status: station.status,
    website_url: station.website_url ?? '',
  };
}

function emptyForm(defaultRegion: string): StationFormState {
  return {
    address: '',
    coverage_area: '',
    cover_image_url: '',
    email: '',
    map_label: '',
    map_lat: '',
    map_lng: '',
    moderation_note: '',
    name: '',
    phone: '',
    photos_text: '',
    region_key: defaultRegion,
    slug: '',
    source_region_label: '',
    source_url: '',
    station_type: '',
    status: 'pending',
    website_url: '',
  };
}

function parsePhotosText(photosText: string) {
  return photosText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line, index) => {
      const [image_url = '', thumb_url = '', alt = ''] = line.split('|').map((part) => part.trim());
      return {
        alt: alt || undefined,
        image_url,
        sort_order: index,
        thumb_url: thumb_url || undefined,
      };
    })
    .filter((photo) => photo.image_url.length > 0);
}

export function RescueStationAdminDashboard() {
  const locale = useLocale();
  const t = useTranslations();

  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regions, setRegions] = useState<RescueStationRegion[]>([]);
  const [stations, setStations] = useState<RescueStation[]>([]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create');
  const [editingStationId, setEditingStationId] = useState<number | null>(null);
  const [form, setForm] = useState<StationFormState>(emptyForm(''));
  const [saving, setSaving] = useState(false);
  const [actionDialog, setActionDialog] = useState<PendingAction | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const defaultRegion = useMemo(() => regions[0]?.key ?? '', [regions]);

  const loadStations = useCallback(
    async (nextStatus: AdminStatusFilter) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/admin/rescue-stations?status=${nextStatus}`);
        if (!res.ok) {
          throw new Error(`Failed to load (${res.status})`);
        }
        const json = (await res.json()) as AdminResponse;
        setRegions(Array.isArray(json.regions) ? json.regions : []);
        setStations(Array.isArray(json.stations) ? json.stations : []);
      } catch (caughtError) {
        console.error('Failed to load admin rescue stations:', caughtError);
        setError(t('pages.rescueStations.admin.loadFailed'));
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void loadStations(statusFilter);
  }, [loadStations, statusFilter]);

  useEffect(() => {
    if (!dialogOpen && defaultRegion) {
      setForm((prev) => (prev.region_key ? prev : { ...prev, region_key: defaultRegion }));
    }
  }, [defaultRegion, dialogOpen]);

  const openCreateDialog = () => {
    setDialogMode('create');
    setEditingStationId(null);
    setForm(emptyForm(defaultRegion));
    setDialogOpen(true);
  };

  const openEditDialog = (station: RescueStation) => {
    setDialogMode('edit');
    setEditingStationId(station.id);
    setForm(stationToForm(station));
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingStationId(null);
    setSaving(false);
  };

  const openRejectDialog = (stationId: number) => {
    setRejectNote('');
    setActionDialog({ stationId, type: 'reject' });
  };

  const openDeleteDialog = (stationId: number) => {
    setActionDialog({ stationId, type: 'delete' });
  };

  const closeActionDialog = () => {
    setActionDialog(null);
    setRejectNote('');
  };

  const updateForm = <K extends keyof StationFormState>(key: K, value: StationFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const onSave = async () => {
    if (!form.name.trim() || !form.region_key) {
      return;
    }

    setSaving(true);

    const payload = {
      address: form.address.trim() || undefined,
      coverage_area: form.coverage_area.trim() || undefined,
      cover_image_url: form.cover_image_url.trim() || undefined,
      email: form.email.trim() || undefined,
      map_label: form.map_label.trim() || undefined,
      map_lat: form.map_lat.trim() ? Number(form.map_lat) : undefined,
      map_lng: form.map_lng.trim() ? Number(form.map_lng) : undefined,
      moderation_note: form.moderation_note.trim() || undefined,
      name: form.name.trim(),
      phone: form.phone.trim() || undefined,
      photos: parsePhotosText(form.photos_text),
      region_key: form.region_key,
      slug: form.slug.trim() || undefined,
      source_region_label: form.source_region_label.trim() || undefined,
      source_url: form.source_url.trim() || undefined,
      station_type: form.station_type.trim() || undefined,
      status: form.status,
      website_url: form.website_url.trim() || undefined,
    };

    try {
      const endpoint =
        dialogMode === 'create' ? '/api/admin/rescue-stations' : `/api/admin/rescue-stations/${editingStationId}`;
      const method = dialogMode === 'create' ? 'POST' : 'PATCH';
      const response = await fetch(endpoint, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Save failed (${response.status})`);
      }

      closeDialog();
      await loadStations(statusFilter);
    } catch (caughtError) {
      console.error('Failed to save rescue station:', caughtError);
      setError(t('pages.rescueStations.admin.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const onApprove = async (stationId: number) => {
    try {
      const response = await fetch(`/api/admin/rescue-stations/${stationId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'approved' }),
      });
      if (!response.ok) {
        throw new Error(`Approve failed (${response.status})`);
      }
      await loadStations(statusFilter);
    } catch (caughtError) {
      console.error('Failed to approve rescue station:', caughtError);
      setError(t('pages.rescueStations.admin.approveFailed'));
    }
  };

  const onConfirmReject = async () => {
    if (!actionDialog || actionDialog.type !== 'reject') {
      return;
    }

    try {
      const response = await fetch(`/api/admin/rescue-stations/${actionDialog.stationId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          moderation_note: rejectNote.trim() || undefined,
          status: 'rejected',
        }),
      });
      if (!response.ok) {
        throw new Error(`Reject failed (${response.status})`);
      }
      closeActionDialog();
      await loadStations(statusFilter);
    } catch (caughtError) {
      console.error('Failed to reject rescue station:', caughtError);
      setError(t('pages.rescueStations.admin.rejectFailed'));
    }
  };

  const onConfirmDelete = async () => {
    if (!actionDialog || actionDialog.type !== 'delete') {
      return;
    }

    try {
      const response = await fetch(`/api/admin/rescue-stations/${actionDialog.stationId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error(`Delete failed (${response.status})`);
      }
      closeActionDialog();
      await loadStations(statusFilter);
    } catch (caughtError) {
      console.error('Failed to delete rescue station:', caughtError);
      setError(t('pages.rescueStations.admin.deleteFailed'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_ORDER.map((status) => (
          <Button
            key={status}
            variant={statusFilter === status ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter(status)}>
            {t(`pages.rescueStations.status.${status}`)}
          </Button>
        ))}
        <Button size="sm" onClick={openCreateDialog}>
          {t('pages.rescueStations.admin.create')}
        </Button>
      </div>

      {error ? <p className="text-sm text-rose-700">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : stations.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('pages.rescueStations.admin.empty')}</p>
      ) : (
        <div className="grid gap-3">
          {stations.map((station) => {
            const regionName =
              (locale === 'cs'
                ? regions.find((region) => region.key === station.region_key)?.name_cs
                : regions.find((region) => region.key === station.region_key)?.name_en) ?? station.region_key;
            return (
              <Card key={station.id}>
                <CardHeader>
                  <CardTitle className="text-lg">{station.name}</CardTitle>
                  <CardDescription>
                    {regionName} · {t(`pages.rescueStations.status.${station.status}`)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {station.address ? <p className="text-sm text-muted-foreground">{station.address}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    {station.status !== 'approved' ? (
                      <Button size="sm" onClick={() => void onApprove(station.id)}>
                        {t('pages.rescueStations.admin.approve')}
                      </Button>
                    ) : null}
                    {station.status !== 'rejected' ? (
                      <Button size="sm" variant="outline" onClick={() => openRejectDialog(station.id)}>
                        {t('pages.rescueStations.admin.reject')}
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => openEditDialog(station)}>
                      {t('common.edit')}
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => openDeleteDialog(station.id)}>
                      {t('pages.rescueStations.admin.delete')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'create'
                ? t('pages.rescueStations.admin.createDialogTitle')
                : t('pages.rescueStations.admin.editDialogTitle')}
            </DialogTitle>
            <DialogDescription>{t('pages.rescueStations.admin.dialogDescription')}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="admin-name">{t('forms.rescueStations.name')}</Label>
              <Input id="admin-name" value={form.name} onChange={(event) => updateForm('name', event.target.value)} />
            </div>

            <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
              <div className="grid gap-2">
                <Label htmlFor="admin-region">{t('forms.rescueStations.region')}</Label>
                <Select value={form.region_key} onValueChange={(value) => updateForm('region_key', value)}>
                  <SelectTrigger id="admin-region" aria-label={t('forms.rescueStations.region')}>
                    <SelectValue placeholder={t('forms.rescueStations.region')} />
                  </SelectTrigger>
                  <SelectContent>
                    {regions.map((region) => (
                      <SelectItem key={region.key} value={region.key}>
                        {locale === 'cs' ? region.name_cs : region.name_en}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="admin-status">{t('forms.rescueStations.status')}</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) => updateForm('status', value as RescueStationStatus)}>
                  <SelectTrigger id="admin-status" aria-label={t('forms.rescueStations.status')}>
                    <SelectValue placeholder={t('forms.rescueStations.status')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">{t('pages.rescueStations.status.pending')}</SelectItem>
                    <SelectItem value="approved">{t('pages.rescueStations.status.approved')}</SelectItem>
                    <SelectItem value="rejected">{t('pages.rescueStations.status.rejected')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
              <div className="grid gap-2">
                <Label htmlFor="admin-phone">{t('forms.rescueStations.phone')}</Label>
                <Input
                  id="admin-phone"
                  value={form.phone}
                  onChange={(event) => updateForm('phone', event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="admin-email">{t('forms.rescueStations.email')}</Label>
                <Input
                  id="admin-email"
                  value={form.email}
                  onChange={(event) => updateForm('email', event.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-address">{t('forms.rescueStations.address')}</Label>
              <Textarea
                id="admin-address"
                value={form.address}
                onChange={(event) => updateForm('address', event.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-coverage">{t('forms.rescueStations.coverageArea')}</Label>
              <Textarea
                id="admin-coverage"
                value={form.coverage_area}
                onChange={(event) => updateForm('coverage_area', event.target.value)}
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
              <div className="grid gap-2">
                <Label htmlFor="admin-station-type">{t('forms.rescueStations.stationType')}</Label>
                <Input
                  id="admin-station-type"
                  value={form.station_type}
                  onChange={(event) => updateForm('station_type', event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="admin-website">{t('forms.rescueStations.website')}</Label>
                <Input
                  id="admin-website"
                  value={form.website_url}
                  onChange={(event) => updateForm('website_url', event.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
              <div className="grid gap-2">
                <Label htmlFor="admin-slug">{t('forms.rescueStations.slug')}</Label>
                <Input id="admin-slug" value={form.slug} onChange={(event) => updateForm('slug', event.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="admin-source-url">{t('forms.rescueStations.sourceUrl')}</Label>
                <Input
                  id="admin-source-url"
                  value={form.source_url}
                  onChange={(event) => updateForm('source_url', event.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
              <div className="grid gap-2">
                <Label htmlFor="admin-map-lat">{t('forms.rescueStations.mapLat')}</Label>
                <Input
                  id="admin-map-lat"
                  value={form.map_lat}
                  onChange={(event) => updateForm('map_lat', event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="admin-map-lng">{t('forms.rescueStations.mapLng')}</Label>
                <Input
                  id="admin-map-lng"
                  value={form.map_lng}
                  onChange={(event) => updateForm('map_lng', event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="admin-map-label">{t('forms.rescueStations.mapLabel')}</Label>
                <Input
                  id="admin-map-label"
                  value={form.map_label}
                  onChange={(event) => updateForm('map_label', event.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-cover-url">{t('forms.rescueStations.coverImageUrl')}</Label>
              <Input
                id="admin-cover-url"
                value={form.cover_image_url}
                onChange={(event) => updateForm('cover_image_url', event.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-photos">{t('forms.rescueStations.photos')}</Label>
              <Textarea
                id="admin-photos"
                value={form.photos_text}
                onChange={(event) => updateForm('photos_text', event.target.value)}
                placeholder="image_url|thumb_url|alt"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-note">{t('forms.rescueStations.note')}</Label>
              <Textarea
                id="admin-note"
                value={form.moderation_note}
                onChange={(event) => updateForm('moderation_note', event.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" onClick={closeDialog} disabled={saving}>
                {t('common.cancel')}
              </Button>
              <Button onClick={() => void onSave()} disabled={saving || !form.name.trim() || !form.region_key}>
                {saving ? t('pages.rescueStations.admin.saving') : t('pages.rescueStations.admin.save')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={actionDialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            closeActionDialog();
          }
        }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionDialog?.type === 'delete'
                ? t('pages.rescueStations.admin.delete')
                : t('pages.rescueStations.admin.reject')}
            </DialogTitle>
            <DialogDescription>
              {actionDialog?.type === 'delete'
                ? t('pages.rescueStations.admin.deleteConfirm')
                : t('pages.rescueStations.admin.rejectPrompt')}
            </DialogDescription>
          </DialogHeader>

          {actionDialog?.type === 'reject' ? (
            <div className="grid gap-2">
              <Label htmlFor="admin-reject-note">{t('forms.rescueStations.note')}</Label>
              <Textarea
                id="admin-reject-note"
                value={rejectNote}
                onChange={(event) => setRejectNote(event.target.value)}
              />
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <Button variant="outline" onClick={closeActionDialog}>
              {t('common.cancel')}
            </Button>
            {actionDialog?.type === 'delete' ? (
              <Button variant="destructive" onClick={() => void onConfirmDelete()}>
                {t('common.confirm')}
              </Button>
            ) : (
              <Button onClick={() => void onConfirmReject()}>{t('common.confirm')}</Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
