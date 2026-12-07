'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { FormInput } from '@/app/components/ui/form-input';
import { Label } from '@/app/components/ui/label';
import { Select } from '@/app/components/ui/select';
import { Spinner } from '@/app/components/ui/spinner';
import {
  validateAddress,
  validateCity,
  validateEmail,
  validateName,
  validatePhone,
  validatePostalCode,
  validateState,
} from '@/app/lib/validation';

export interface ShippingInfo {
  firstName: string;
  lastName: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone: string;
}

export const EMPTY_SHIPPING: ShippingInfo = {
  firstName: '',
  lastName: '',
  email: '',
  address: '',
  city: '',
  state: '',
  zipCode: '',
  country: 'US',
  phone: '',
};

export function ShippingForm({
  value,
  onChange,
  onSubmit,
  submitting,
}: {
  value: ShippingInfo;
  onChange: (value: ShippingInfo) => void;
  onSubmit: () => void;
  submitting: boolean;
}) {
  const [invalid, setInvalid] = useState<Partial<Record<keyof ShippingInfo, boolean>>>({});
  const postalLabel = value.country === 'CA' ? 'postal code' : 'ZIP code';

  /** The props every text field shares: value, change, validation and its message. */
  const field = (
    name: keyof ShippingInfo,
    validate: (input: string) => boolean,
    message: string
  ) => ({
    id: name,
    value: value[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      onChange({ ...value, [name]: event.target.value }),
    validate,
    validationMessage: `Please enter a valid ${message}`,
    onValidationChange: (isValid: boolean) =>
      setInvalid((current) => ({ ...current, [name]: !isValid })),
    required: true,
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (Object.values(invalid).some(Boolean)) {
      toast.error('Please fix the highlighted fields before continuing');
      return;
    }
    onSubmit();
  };

  return (
    <form onSubmit={handleSubmit} className="mt-10 space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <FormInput
          label="First name"
          autoComplete="given-name"
          {...field('firstName', validateName, 'first name')}
        />
        <FormInput
          label="Last name"
          autoComplete="family-name"
          {...field('lastName', validateName, 'last name')}
        />
      </div>

      <FormInput
        label="Email"
        type="email"
        autoComplete="email"
        hint="Your receipt and shipping notice go here."
        {...field('email', validateEmail, 'email address')}
      />

      <FormInput
        label="Street address"
        autoComplete="street-address"
        {...field('address', validateAddress, 'address')}
      />

      <div className="grid gap-6 sm:grid-cols-2">
        <FormInput
          label="City"
          autoComplete="address-level2"
          {...field('city', validateCity, 'city')}
        />
        <FormInput
          label="State / province"
          autoComplete="address-level1"
          {...field('state', validateState, 'state')}
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <FormInput
          label={value.country === 'CA' ? 'Postal code' : 'ZIP code'}
          autoComplete="postal-code"
          placeholder={value.country === 'CA' ? 'A1A 1A1' : '12345'}
          {...field('zipCode', (input) => validatePostalCode(input, value.country), postalLabel)}
        />

        <div className="space-y-2">
          <Label htmlFor="country">Country</Label>
          <Select
            id="country"
            name="country"
            autoComplete="country"
            value={value.country}
            onChange={(event) => {
              onChange({ ...value, country: event.target.value, zipCode: '' });
              setInvalid((current) => ({ ...current, zipCode: false }));
            }}
          >
            <option value="US">United States</option>
            <option value="CA">Canada</option>
          </Select>
        </div>
      </div>

      <FormInput
        label="Telephone"
        type="tel"
        autoComplete="tel"
        {...field('phone', validatePhone, 'phone number')}
      />

      <Button type="submit" size="lg" full disabled={submitting}>
        {submitting ? (
          <Spinner size="sm" tone="inverse" label="Preparing payment" />
        ) : (
          'Continue to payment'
        )}
      </Button>
    </form>
  );
}
