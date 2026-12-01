// Courses joined the Library (docs/ACADEMY-PLAN.md phase 3): old links land on its Courses chip.
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => redirect(308, '/my/learn/library?kind=course');
