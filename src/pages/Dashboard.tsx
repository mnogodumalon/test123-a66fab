import { useState, useEffect } from 'react';
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Euro,
  PlusCircle,
  Calendar,
  CreditCard,
  Tag
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { APP_IDS } from '@/types/app';
import type { Kategorien, Ausgaben, Budgets } from '@/types/app';

// Farb-Mapping für Kategorien
const FARB_MAPPING: Record<string, string> = {
  rot: '#ef4444',
  blau: '#3b82f6',
  gruen: '#22c55e',
  gelb: '#eab308',
  orange: '#f97316',
  lila: '#a855f7',
  rosa: '#ec4899',
  grau: '#6b7280',
};

// Standard-Farben für Recharts
const CHART_COLORS = ['#3b82f6', '#22c55e', '#f97316', '#a855f7', '#ec4899', '#eab308', '#06b6d4', '#8b5cf6'];

export default function Dashboard() {
  // State Management
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kategorien, setKategorien] = useState<Kategorien[]>([]);
  const [ausgaben, setAusgaben] = useState<Ausgaben[]>([]);
  const [budgets, setBudgets] = useState<Budgets[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State für neue Ausgabe
  const [formData, setFormData] = useState({
    betrag: '',
    kategorie: '',
    beschreibung: '',
    datum: format(new Date(), 'yyyy-MM-dd'),
    zahlungsort: '',
    zahlungsmethode: 'bargeld',
    notizen: '',
  });

  // Daten laden beim Mount
  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setLoading(true);
      setError(null);

      const [kategorienData, ausgabenData, budgetsData] = await Promise.all([
        LivingAppsService.getKategorien(),
        LivingAppsService.getAusgaben(),
        LivingAppsService.getBudgets(),
      ]);

      setKategorien(kategorienData);
      setAusgaben(ausgabenData);
      setBudgets(budgetsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Laden der Daten');
      console.error('Fehler beim Laden:', err);
    } finally {
      setLoading(false);
    }
  }

  // Neue Ausgabe erstellen
  async function handleSubmitAusgabe(e: React.FormEvent) {
    e.preventDefault();

    if (!formData.betrag || !formData.kategorie || !formData.beschreibung) {
      alert('Bitte fülle alle Pflichtfelder aus!');
      return;
    }

    try {
      setSubmitting(true);

      // Datum in korrektes Format konvertieren (date/datetimeminute)
      const datumForAPI = formData.datum + 'T12:00'; // YYYY-MM-DDTHH:MM (ohne Sekunden!)

      // Kategorie URL erstellen
      const kategorieUrl = createRecordUrl(APP_IDS.KATEGORIEN, formData.kategorie);

      await LivingAppsService.createAusgabenEntry({
        betrag: parseFloat(formData.betrag),
        kategorie: kategorieUrl,
        beschreibung: formData.beschreibung,
        datum: datumForAPI,
        zahlungsort: formData.zahlungsort || undefined,
        zahlungsmethode: formData.zahlungsmethode as any,
        notizen: formData.notizen || undefined,
      });

      // Dialog schließen und Daten neu laden
      setDialogOpen(false);
      setFormData({
        betrag: '',
        kategorie: '',
        beschreibung: '',
        datum: format(new Date(), 'yyyy-MM-dd'),
        zahlungsort: '',
        zahlungsmethode: 'bargeld',
        notizen: '',
      });

      await loadData();
      alert('Ausgabe erfolgreich hinzugefügt!');
    } catch (err) {
      alert('Fehler beim Speichern: ' + (err instanceof Error ? err.message : 'Unbekannter Fehler'));
      console.error('Fehler beim Speichern:', err);
    } finally {
      setSubmitting(false);
    }
  }

  // Berechnungen
  const currentMonth = new Date();
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);

  // Ausgaben des aktuellen Monats
  const currentMonthAusgaben = ausgaben.filter(a => {
    if (!a.fields.datum) return false;
    const datum = new Date(a.fields.datum);
    return datum >= monthStart && datum <= monthEnd;
  });

  const totalAusgabenMonat = currentMonthAusgaben.reduce((sum, a) => sum + (a.fields.betrag || 0), 0);

  // Vormonat zum Vergleich
  const lastMonthStart = startOfMonth(subMonths(currentMonth, 1));
  const lastMonthEnd = endOfMonth(subMonths(currentMonth, 1));
  const lastMonthAusgaben = ausgaben.filter(a => {
    if (!a.fields.datum) return false;
    const datum = new Date(a.fields.datum);
    return datum >= lastMonthStart && datum <= lastMonthEnd;
  });
  const totalAusgabenVormonat = lastMonthAusgaben.reduce((sum, a) => sum + (a.fields.betrag || 0), 0);

  // Trend berechnen
  const trend = totalAusgabenVormonat > 0
    ? ((totalAusgabenMonat - totalAusgabenVormonat) / totalAusgabenVormonat) * 100
    : 0;

  // Budget-Berechnungen
  const totalBudget = budgets.reduce((sum, b) => sum + (b.fields.budgetbetrag || 0), 0);
  const budgetVerbrauch = totalBudget > 0 ? (totalAusgabenMonat / totalBudget) * 100 : 0;

  // Ausgaben nach Kategorie gruppieren
  const ausgabenByKategorie: Record<string, number> = {};
  currentMonthAusgaben.forEach(a => {
    const katId = extractRecordId(a.fields.kategorie);
    if (katId) {
      ausgabenByKategorie[katId] = (ausgabenByKategorie[katId] || 0) + (a.fields.betrag || 0);
    }
  });

  // Top 3 Kategorien
  const topKategorien = Object.entries(ausgabenByKategorie)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([katId, betrag]) => {
      const kat = kategorien.find(k => k.record_id === katId);
      return {
        name: kat?.fields.kategoriename || 'Unbekannt',
        betrag,
        farbe: kat?.fields.farbe ? FARB_MAPPING[kat.fields.farbe] : '#6b7280',
      };
    });

  // Budget-Details mit Fortschritt
  const budgetDetails = budgets.map(budget => {
    const katId = extractRecordId(budget.fields.kategorie);
    const kat = kategorien.find(k => k.record_id === katId);
    const ausgabenBetrag = katId ? (ausgabenByKategorie[katId] || 0) : 0;
    const budgetBetrag = budget.fields.budgetbetrag || 0;
    const prozent = budgetBetrag > 0 ? (ausgabenBetrag / budgetBetrag) * 100 : 0;

    return {
      kategorieName: kat?.fields.kategoriename || 'Unbekannt',
      farbe: kat?.fields.farbe ? FARB_MAPPING[kat.fields.farbe] : '#6b7280',
      ausgaben: ausgabenBetrag,
      budget: budgetBetrag,
      prozent,
      zeitraum: budget.fields.zeitraum_typ || 'monatlich',
      status: prozent > 100 ? 'over' : prozent > 80 ? 'warning' : 'ok',
    };
  }).sort((a, b) => b.prozent - a.prozent);

  // Daten für Pie Chart (Top 5 Kategorien)
  const pieData = Object.entries(ausgabenByKategorie)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([katId, betrag], index) => {
      const kat = kategorien.find(k => k.record_id === katId);
      return {
        name: kat?.fields.kategoriename || 'Unbekannt',
        value: betrag,
        color: kat?.fields.farbe ? FARB_MAPPING[kat.fields.farbe] : CHART_COLORS[index % CHART_COLORS.length],
      };
    });

  // Daten für Line Chart (letzte 6 Monate)
  const lineData = Array.from({ length: 6 }, (_, i) => {
    const monthDate = subMonths(currentMonth, 5 - i);
    const start = startOfMonth(monthDate);
    const end = endOfMonth(monthDate);

    const monthAusgaben = ausgaben.filter(a => {
      if (!a.fields.datum) return false;
      const datum = new Date(a.fields.datum);
      return datum >= start && datum <= end;
    });

    const total = monthAusgaben.reduce((sum, a) => sum + (a.fields.betrag || 0), 0);

    return {
      monat: format(monthDate, 'MMM', { locale: de }),
      ausgaben: total,
    };
  });

  // Letzte 5 Ausgaben
  const letzteAusgaben = [...ausgaben]
    .sort((a, b) => {
      const dateA = a.fields.datum ? new Date(a.fields.datum).getTime() : 0;
      const dateB = b.fields.datum ? new Date(b.fields.datum).getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, 5);

  // Loading State
  if (loading) {
    return (
      <div className="container mx-auto p-6 flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Daten werden geladen...</p>
        </div>
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className="container mx-auto p-6">
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              Fehler beim Laden
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground mb-4">{error}</p>
            <Button onClick={loadData}>Erneut versuchen</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Finanzmanager Dashboard</h1>
          <p className="text-muted-foreground">
            {format(currentMonth, 'MMMM yyyy', { locale: de })}
          </p>
        </div>

        {/* Action Button für neue Ausgabe */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="lg" className="gap-2">
              <PlusCircle className="h-5 w-5" />
              Neue Ausgabe
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Neue Ausgabe erfassen</DialogTitle>
              <DialogDescription>
                Füge eine neue Ausgabe hinzu
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmitAusgabe} className="space-y-4">
              <div>
                <Label htmlFor="betrag">Betrag (EUR) *</Label>
                <Input
                  id="betrag"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.betrag}
                  onChange={(e) => setFormData({ ...formData, betrag: e.target.value })}
                  required
                />
              </div>

              <div>
                <Label htmlFor="kategorie">Kategorie *</Label>
                <Select
                  value={formData.kategorie}
                  onValueChange={(value) => setFormData({ ...formData, kategorie: value })}
                  required
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Kategorie wählen..." />
                  </SelectTrigger>
                  <SelectContent>
                    {kategorien.map((kat) => (
                      <SelectItem key={kat.record_id} value={kat.record_id}>
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{
                              backgroundColor: kat.fields.farbe
                                ? FARB_MAPPING[kat.fields.farbe]
                                : '#6b7280'
                            }}
                          />
                          {kat.fields.kategoriename || 'Unbenannt'}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="beschreibung">Beschreibung *</Label>
                <Input
                  id="beschreibung"
                  value={formData.beschreibung}
                  onChange={(e) => setFormData({ ...formData, beschreibung: e.target.value })}
                  placeholder="Wofür?"
                  required
                />
              </div>

              <div>
                <Label htmlFor="datum">Datum</Label>
                <Input
                  id="datum"
                  type="date"
                  value={formData.datum}
                  onChange={(e) => setFormData({ ...formData, datum: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="zahlungsort">Zahlungsort</Label>
                <Input
                  id="zahlungsort"
                  value={formData.zahlungsort}
                  onChange={(e) => setFormData({ ...formData, zahlungsort: e.target.value })}
                  placeholder="z.B. Supermarkt"
                />
              </div>

              <div>
                <Label htmlFor="zahlungsmethode">Zahlungsmethode</Label>
                <Select
                  value={formData.zahlungsmethode}
                  onValueChange={(value) => setFormData({ ...formData, zahlungsmethode: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bargeld">Bargeld</SelectItem>
                    <SelectItem value="kreditkarte">Kreditkarte</SelectItem>
                    <SelectItem value="debitkarte">Debitkarte</SelectItem>
                    <SelectItem value="paypal">PayPal</SelectItem>
                    <SelectItem value="ueberweisung">Überweisung</SelectItem>
                    <SelectItem value="sonstige">Sonstige</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="notizen">Notizen</Label>
                <Textarea
                  id="notizen"
                  value={formData.notizen}
                  onChange={(e) => setFormData({ ...formData, notizen: e.target.value })}
                  placeholder="Weitere Notizen..."
                  rows={3}
                />
              </div>

              <div className="flex gap-2 pt-4">
                <Button type="submit" disabled={submitting} className="flex-1">
                  {submitting ? 'Wird gespeichert...' : 'Ausgabe speichern'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                  disabled={submitting}
                >
                  Abbrechen
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Ausgaben diesen Monat</CardTitle>
            <Euro className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalAusgabenMonat.toFixed(2)} €</div>
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
              {trend > 0 ? (
                <>
                  <TrendingUp className="h-3 w-3 text-red-500" />
                  <span className="text-red-500">+{trend.toFixed(1)}%</span>
                </>
              ) : trend < 0 ? (
                <>
                  <TrendingDown className="h-3 w-3 text-green-500" />
                  <span className="text-green-500">{trend.toFixed(1)}%</span>
                </>
              ) : (
                <span>±0%</span>
              )}
              <span className="ml-1">vs. Vormonat</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Budget-Verbrauch</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{budgetVerbrauch.toFixed(1)}%</div>
            <Progress value={budgetVerbrauch} className="mt-2" />
            <p className="text-xs text-muted-foreground mt-2">
              {totalAusgabenMonat.toFixed(2)} € von {totalBudget.toFixed(2)} €
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Anzahl Transaktionen</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currentMonthAusgaben.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Diesen Monat erfasst
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Ø Ausgabe</CardTitle>
            <Tag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {currentMonthAusgaben.length > 0
                ? (totalAusgabenMonat / currentMonthAusgaben.length).toFixed(2)
                : '0.00'} €
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Pro Transaktion
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Budget-Übersicht */}
      <Card>
        <CardHeader>
          <CardTitle>Budget-Übersicht</CardTitle>
          <CardDescription>Verbrauch nach Kategorien</CardDescription>
        </CardHeader>
        <CardContent>
          {budgetDetails.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <AlertCircle className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>Noch keine Budgets definiert</p>
              <p className="text-sm mt-1">Erstelle Budgets um den Überblick zu behalten</p>
            </div>
          ) : (
            <div className="space-y-4">
              {budgetDetails.map((budget, index) => (
                <div key={index}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: budget.farbe }}
                      />
                      <span className="font-medium">{budget.kategorieName}</span>
                      <Badge variant={budget.status === 'over' ? 'destructive' : budget.status === 'warning' ? 'outline' : 'secondary'}>
                        {budget.zeitraum}
                      </Badge>
                    </div>
                    <div className="text-right">
                      <span className="font-medium">{budget.ausgaben.toFixed(2)} €</span>
                      <span className="text-muted-foreground text-sm"> / {budget.budget.toFixed(2)} €</span>
                    </div>
                  </div>
                  <Progress
                    value={Math.min(budget.prozent, 100)}
                    className={
                      budget.status === 'over'
                        ? '[&>div]:bg-red-500'
                        : budget.status === 'warning'
                        ? '[&>div]:bg-yellow-500'
                        : ''
                    }
                  />
                  <div className="flex justify-between mt-1">
                    <span className="text-xs text-muted-foreground">
                      {budget.prozent.toFixed(1)}% verbraucht
                    </span>
                    {budget.status === 'over' && (
                      <span className="text-xs text-red-500 font-medium">
                        {(budget.ausgaben - budget.budget).toFixed(2)} € überschritten
                      </span>
                    )}
                    {budget.status === 'warning' && (
                      <span className="text-xs text-yellow-600 font-medium">
                        Nur noch {(budget.budget - budget.ausgaben).toFixed(2)} € verfügbar
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Ausgaben-Trend */}
        <Card>
          <CardHeader>
            <CardTitle>Ausgaben-Trend</CardTitle>
            <CardDescription>Letzte 6 Monate</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={lineData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="monat" />
                <YAxis />
                <Tooltip
                  formatter={(value: number) => `${value.toFixed(2)} €`}
                  labelStyle={{ color: '#000' }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="ausgaben"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  name="Ausgaben"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Kategorien-Verteilung */}
        <Card>
          <CardHeader>
            <CardTitle>Kategorien-Verteilung</CardTitle>
            <CardDescription>Top 5 diesen Monat</CardDescription>
          </CardHeader>
          <CardContent>
            {pieData.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Tag className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>Noch keine Ausgaben erfasst</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => `${value.toFixed(2)} €`} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Kategorien & Letzte Ausgaben */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Top Kategorien */}
        <Card>
          <CardHeader>
            <CardTitle>Top Kategorien</CardTitle>
            <CardDescription>Meiste Ausgaben diesen Monat</CardDescription>
          </CardHeader>
          <CardContent>
            {topKategorien.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Tag className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>Noch keine Kategorien mit Ausgaben</p>
              </div>
            ) : (
              <div className="space-y-4">
                {topKategorien.map((kat, index) => (
                  <div key={index} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="text-2xl font-bold text-muted-foreground">
                        #{index + 1}
                      </div>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-4 h-4 rounded-full"
                          style={{ backgroundColor: kat.farbe }}
                        />
                        <span className="font-medium">{kat.name}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{kat.betrag.toFixed(2)} €</div>
                      <div className="text-xs text-muted-foreground">
                        {totalAusgabenMonat > 0
                          ? ((kat.betrag / totalAusgabenMonat) * 100).toFixed(1)
                          : '0'}% des Gesamtbudgets
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Letzte Ausgaben */}
        <Card>
          <CardHeader>
            <CardTitle>Letzte Ausgaben</CardTitle>
            <CardDescription>Neueste 5 Transaktionen</CardDescription>
          </CardHeader>
          <CardContent>
            {letzteAusgaben.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <CreditCard className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>Noch keine Ausgaben erfasst</p>
                <p className="text-sm mt-1">Füge deine erste Ausgabe hinzu</p>
              </div>
            ) : (
              <div className="space-y-4">
                {letzteAusgaben.map((ausgabe) => {
                  const katId = extractRecordId(ausgabe.fields.kategorie);
                  const kat = kategorien.find(k => k.record_id === katId);

                  return (
                    <div key={ausgabe.record_id} className="flex items-start justify-between pb-4 border-b last:border-0">
                      <div className="flex items-start gap-3 flex-1">
                        <div
                          className="w-3 h-3 rounded-full mt-1 flex-shrink-0"
                          style={{
                            backgroundColor: kat?.fields.farbe
                              ? FARB_MAPPING[kat.fields.farbe]
                              : '#6b7280'
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">
                            {ausgabe.fields.beschreibung || 'Keine Beschreibung'}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                            <Calendar className="h-3 w-3" />
                            {ausgabe.fields.datum
                              ? format(new Date(ausgabe.fields.datum), 'dd.MM.yyyy', { locale: de })
                              : 'Kein Datum'}
                            {ausgabe.fields.zahlungsort && (
                              <>
                                <span>•</span>
                                <span>{ausgabe.fields.zahlungsort}</span>
                              </>
                            )}
                          </div>
                          {kat && (
                            <Badge variant="secondary" className="mt-1 text-xs">
                              {kat.fields.kategoriename}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="text-right ml-4 flex-shrink-0">
                        <div className="font-bold text-lg">
                          {ausgabe.fields.betrag?.toFixed(2) || '0.00'} €
                        </div>
                        {ausgabe.fields.zahlungsmethode && (
                          <div className="text-xs text-muted-foreground capitalize">
                            {ausgabe.fields.zahlungsmethode}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
