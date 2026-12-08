import { sql } from 'drizzle-orm';

import { db } from '@/app/db';
import { adminEvents, contactMessages } from '@/app/db/schema';

import type { Actor } from './studio';

/** open / handled / all: contact-form messages · newsletter: sign-ups, which need no reply. */
export type MessageFilter = 'open' | 'handled' | 'all' | 'newsletter';

/**
 * A message's state is its latest `contact.handled` / `contact.reopened` activity record, so the
 * inbox needs no column of its own and every change says who made it and when.
 */
const HANDLED = sql`coalesce((
  select e.action = 'contact.handled' from ${adminEvents} e
  where e.entity_type = 'contact' and e.entity_id = m.id
    and e.action in ('contact.handled', 'contact.reopened')
  order by e.created_at desc limit 1
), false)`;

/** The inbox, newest first, with counts for the tabs. Callers must have checked requireAdmin. */
export async function listContactMessages(query: {
  filter: MessageFilter;
  page: number;
  pageSize: number;
}) {
  const where =
    query.filter === 'newsletter'
      ? sql`where kind = 'newsletter'`
      : query.filter === 'all'
        ? sql`where kind = 'contact'`
        : query.filter === 'handled'
          ? sql`where kind = 'contact' and handled`
          : sql`where kind = 'contact' and not handled`;
  const { rows } = await db.execute<{
    id: string;
    kind: 'contact' | 'newsletter';
    name: string;
    email: string;
    message: string;
    created_at: string;
    handled: boolean;
    has_account: boolean;
  }>(sql`
    with inbox as (
      select m.id, m.kind, m.name, m.email, m.message, m.created_at,
        m.user_id is not null as has_account, ${HANDLED} as handled
      from ${contactMessages} m
    )
    select * from inbox ${where}
    order by created_at desc, id
    limit ${query.pageSize} offset ${(query.page - 1) * query.pageSize}`);
  const counts = await messageCounts();
  return {
    items: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      email: row.email,
      message: row.message,
      createdAt: new Date(row.created_at).toISOString(),
      handled: row.handled,
      hasAccount: row.has_account,
    })),
    total: {
      open: counts.open,
      handled: counts.handled,
      all: counts.open + counts.handled,
      newsletter: counts.newsletter,
    }[query.filter],
    counts,
  };
}

/** Contact messages waiting for a reply and dealt with, and newsletter sign-ups. */
export async function messageCounts() {
  const { rows } = await db.execute<{ open: number; handled: number; newsletter: number }>(sql`
    select
      count(*) filter (where kind = 'contact' and not handled)::int as open,
      count(*) filter (where kind = 'contact' and handled)::int as handled,
      count(*) filter (where kind = 'newsletter')::int as newsletter
    from (select m.kind, ${HANDLED} as handled from ${contactMessages} m) inbox`);
  return {
    open: rows[0]?.open ?? 0,
    handled: rows[0]?.handled ?? 0,
    newsletter: rows[0]?.newsletter ?? 0,
  };
}

/**
 * Marks a contact message handled (or open again), recorded as activity. One statement; no record
 * when the message is already in that state. False if there is no such contact message.
 */
export async function setMessageHandled(actor: Actor, messageId: string, handled: boolean) {
  const action = handled ? 'contact.handled' : 'contact.reopened';
  const { rows } = await db.execute<{ id: string }>(sql`
    with target as (
      select m.id, ${HANDLED} as handled from ${contactMessages} m
      where m.id = ${messageId} and m.kind = 'contact'
    ),
    logged as (
      insert into ${adminEvents} (actor_id, actor_email, action, entity_type, entity_id, changes)
      select ${actor.id}, ${actor.email ?? ''}, ${action}, 'contact', target.id, '{}'::jsonb
      from target where target.handled <> ${handled}
      returning id
    )
    select id from target`);
  return rows.length === 1;
}
