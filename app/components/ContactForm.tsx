'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/app/context/AuthContext';
import { validateEmail } from '@/app/lib/validation';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';

export function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { user } = useAuth();

  // Pre-fill for signed-in visitors; the server attributes the message anyway.
  useEffect(() => {
    if (user?.email) setEmail(user.email);
  }, [user]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!name.trim()) newErrors.name = 'Name is required';
    else if (name.trim().length < 2) newErrors.name = 'Name must be at least 2 characters';

    if (!email.trim()) newErrors.email = 'Email is required';
    else if (!validateEmail(email)) newErrors.email = 'Please enter a valid email address';

    if (!message.trim()) newErrors.message = 'Message is required';
    else if (message.trim().length < 10)
      newErrors.message = 'Message must be at least 10 characters';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!validateForm()) {
      toast.error('Please fix the errors in the form');
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: message.trim() }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? 'Failed to send message');
      }

      toast.success('Message sent — we will reply within two working days.');
      setName('');
      setMessage('');
      setErrors({});
      if (!user) setEmail('');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to send message. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label
          htmlFor="name"
          className="mb-2 block text-label font-medium uppercase text-muted-foreground"
        >
          Name
        </label>
        <Input
          id="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          aria-invalid={errors.name ? true : undefined}
          className={errors.name ? 'border-destructive' : undefined}
          maxLength={100}
        />
        {errors.name ? (
          <p role="alert" className="mt-2 text-caption text-destructive">
            {errors.name}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="email"
          className="mb-2 block text-label font-medium uppercase text-muted-foreground"
        >
          Email
        </label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="your.email@example.com"
          aria-invalid={errors.email ? true : undefined}
          className={errors.email ? 'border-destructive' : undefined}
          disabled={Boolean(user)}
          maxLength={255}
        />
        {errors.email ? (
          <p role="alert" className="mt-2 text-caption text-destructive">
            {errors.email}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="message"
          className="mb-2 block text-label font-medium uppercase text-muted-foreground"
        >
          Message
        </label>
        <Textarea
          id="message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Your message"
          rows={5}
          aria-invalid={errors.message ? true : undefined}
          className={errors.message ? 'border-destructive' : undefined}
          maxLength={1000}
        />
        {errors.message ? (
          <p role="alert" className="mt-2 text-caption text-destructive">
            {errors.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" full disabled={isSubmitting}>
        {isSubmitting ? 'Sending…' : 'Send message'}
      </Button>
    </form>
  );
}
