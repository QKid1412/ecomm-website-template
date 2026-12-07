'use client';

import React from 'react';

import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { cn } from '@/app/lib/utils';

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  validate?: (value: string) => boolean;
  validationMessage?: string;
  onValidationChange?: (isValid: boolean) => void;
  error?: string;
  hint?: string;
}

export const FormInput = React.forwardRef<HTMLInputElement, FormInputProps>(
  (
    { label, validate, validationMessage, onValidationChange, error, hint, className, ...props },
    ref
  ) => {
    const [isValid, setIsValid] = React.useState(true);
    const [isDirty, setIsDirty] = React.useState(false);

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      props.onChange?.(event);
      if (validate) {
        const valid = validate(event.target.value);
        setIsValid(valid);
        onValidationChange?.(valid);
      }
    };

    const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
      setIsDirty(true);
      props.onBlur?.(event);
      if (validate && props.value) {
        const valid = validate(props.value as string);
        setIsValid(valid);
        onValidationChange?.(valid);
      }
    };

    const shownError = (isDirty && !isValid && validationMessage) || error;
    const describedBy = shownError ? `${props.id}-error` : hint ? `${props.id}-hint` : undefined;

    return (
      <div className="space-y-2">
        <Label htmlFor={props.id}>{label}</Label>
        <Input
          ref={ref}
          {...props}
          onChange={handleChange}
          onBlur={handleBlur}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={describedBy}
          className={cn(className, shownError && 'border-destructive')}
        />
        {shownError ? (
          <p id={`${props.id}-error`} role="alert" className="text-caption text-destructive">
            {shownError}
          </p>
        ) : hint ? (
          <p id={`${props.id}-hint`} className="text-caption text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

FormInput.displayName = 'FormInput';
