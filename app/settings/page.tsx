'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { PageHeader } from '@/app/components/layout/PageHeader';
import { FormInput } from '@/app/components/ui/form-input';
import { Skeleton } from '@/app/components/ui/states';
import { Spinner } from '@/app/components/ui/spinner';
import { useAuth } from '@/app/context/AuthContext';
import {
  validateAddress,
  validateCity,
  validateName,
  validatePhone,
  validatePostalCode,
  validateState,
} from '@/app/lib/validation';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Select } from '@/app/components/ui/select';

interface Profile {
  full_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

export default function SettingsPage() {
  const [profile, setProfile] = useState<Profile>({
    full_name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'US',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, boolean>>({});
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/auth?redirectTo=%2Fsettings');
      return;
    }

    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch('/api/me', { signal: controller.signal });
        if (!response.ok) throw new Error('Could not load profile');

        const data = (await response.json()) as { profile: Profile };
        setProfile({ ...data.profile, email: data.profile.email || user.email || '' });
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
        toast.error('We could not load your details');
      } finally {
        setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [user, authLoading, router]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>, field: keyof Profile) =>
    setProfile((current) => ({ ...current, [field]: event.target.value }));

  const handleValidationChange = (isValid: boolean, field: keyof Profile) =>
    setFormErrors((current) => ({ ...current, [field]: !isValid }));

  const handleCountryChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setProfile((current) => ({ ...current, country: event.target.value, postal_code: '' }));
    setFormErrors((current) => ({ ...current, postal_code: false }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;

    if (Object.values(formErrors).some(Boolean)) {
      toast.error('Please fix the highlighted fields before saving');
      return;
    }

    setSaving(true);
    try {
      // The server writes only the session user's own row.
      const response = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: profile.full_name,
          phone: profile.phone,
          address: profile.address,
          city: profile.city,
          state: profile.state,
          postal_code: profile.postal_code,
          country: profile.country,
        }),
      });

      if (!response.ok) throw new Error('We could not save your details');

      toast.success('Your details have been saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'We could not save your details');
    } finally {
      setSaving(false);
    }
  };

  const postalLabel = profile.country === 'CA' ? 'Postal code' : 'ZIP code';

  if (loading) {
    return (
      <>
        <PageHeader eyebrow="Preferences" title="Your details" />
        <div className="container-editorial section space-y-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-64 w-full" />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Preferences"
        title="Your details"
        description="Where we send your orders, and how the store looks to you."
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Account', href: '/account' },
          { label: 'Details' },
        ]}
      />

      <div className="container-editorial section">
        <form onSubmit={handleSubmit} className="max-w-3xl space-y-14">
          <section>
            <h2 className="eyebrow">Personal</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <FormInput
                id="full_name"
                label="Full name"
                autoComplete="name"
                value={profile.full_name}
                onChange={(event) => handleInputChange(event, 'full_name')}
                validate={validateName}
                validationMessage="Please enter a valid name"
                onValidationChange={(isValid) => handleValidationChange(isValid, 'full_name')}
                required
              />

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={profile.email} disabled />
                <p className="text-caption text-muted-foreground">
                  Contact us to change the email on your account.
                </p>
              </div>

              <FormInput
                id="phone"
                label="Telephone"
                type="tel"
                autoComplete="tel"
                value={profile.phone}
                onChange={(event) => handleInputChange(event, 'phone')}
                validate={validatePhone}
                validationMessage="Please enter a valid phone number"
                onValidationChange={(isValid) => handleValidationChange(isValid, 'phone')}
                required
              />
            </div>
          </section>

          <section>
            <h2 className="eyebrow">Shipping address</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormInput
                  id="address"
                  label="Street address"
                  autoComplete="street-address"
                  value={profile.address}
                  onChange={(event) => handleInputChange(event, 'address')}
                  validate={validateAddress}
                  validationMessage="Please enter a valid address"
                  onValidationChange={(isValid) => handleValidationChange(isValid, 'address')}
                  required
                />
              </div>

              <FormInput
                id="city"
                label="City"
                autoComplete="address-level2"
                value={profile.city}
                onChange={(event) => handleInputChange(event, 'city')}
                validate={validateCity}
                validationMessage="Please enter a valid city"
                onValidationChange={(isValid) => handleValidationChange(isValid, 'city')}
                required
              />

              <FormInput
                id="state"
                label="State / province"
                autoComplete="address-level1"
                value={profile.state}
                onChange={(event) => handleInputChange(event, 'state')}
                validate={validateState}
                validationMessage="Please enter a valid state"
                onValidationChange={(isValid) => handleValidationChange(isValid, 'state')}
                required
              />

              <FormInput
                id="postal_code"
                label={postalLabel}
                autoComplete="postal-code"
                value={profile.postal_code}
                onChange={(event) => handleInputChange(event, 'postal_code')}
                validate={(value) => validatePostalCode(value, profile.country)}
                validationMessage={`Please enter a valid ${postalLabel.toLowerCase()}`}
                onValidationChange={(isValid) => handleValidationChange(isValid, 'postal_code')}
                placeholder={profile.country === 'CA' ? 'A1A 1A1' : '12345'}
                required
              />

              <div className="space-y-2">
                <Label htmlFor="country">Country</Label>
                <Select
                  id="country"
                  name="country"
                  autoComplete="country"
                  value={profile.country}
                  onChange={handleCountryChange}
                >
                  <option value="US">United States</option>
                  <option value="CA">Canada</option>
                </Select>
              </div>
            </div>
          </section>

          <div className="border-t border-border pt-8">
            <Button type="submit" size="lg" disabled={saving}>
              {saving ? <Spinner size="sm" tone="inverse" label="Saving" /> : 'Save changes'}
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}
