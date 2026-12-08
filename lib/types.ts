export const MIN_PLAYERS_OPTIONS = ['any', '6', '7', '8'] as const;
export type MinPlayers = (typeof MIN_PLAYERS_OPTIONS)[number];

export function isMinPlayers(value: unknown): value is MinPlayers {
  return MIN_PLAYERS_OPTIONS.some((option) => option === value);
}

export function formatMinPlayersCzech(minimum: MinPlayers): string {
  return minimum === 'any' ? 'Bez minima' : `Min. ${minimum} hráčů`;
}

export interface Vote {
  id: number;
  user_name: string;
  vote_date: string; // YYYY-MM-DD
  attendance: 'yes' | 'no';
  min_players: MinPlayers;
  guests: number;
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: number;
  user_name: string;
  vote_date: string; // YYYY-MM-DD
  comment: string;
  created_at: string;
}

export interface VoteUserSummary {
  name: string;
  minPlayers: MinPlayers;
  guests: number;
}

export interface VoteSummaryBucket {
  count: number; // Number of voters
  guestsCount: number; // Total guests brought by these voters
  totalPlayers: number; // count + guestsCount (0 for 'no')
  users: string[];
  usersWithMinPlayers: VoteUserSummary[];
}

export interface VoteSummary {
  yes: VoteSummaryBucket;
  no: VoteSummaryBucket;
}

export interface DayData {
  date: string;
  votes: Vote[];
  summary: VoteSummary;
  comments: Comment[];
}

export interface WednesdayOverviewRow {
  vote_date: string;
  yes_voters: number;
  yes_guests: number;
  total_players: number;
  no_voters: number;
  comments_count: number;
  enough_players: boolean;
  attendees: string[];
}

export interface PlayerAttendanceStats {
  user_name: string;
  yes_count: number;
  no_count: number;
  guests_brought: number;
  total_spots: number; // yes_count + guests_brought
  last_attended: string | null;
  attendance_rate: number; // percentage of yes / (yes + no)
}

export function createEmptySummary(): VoteSummary {
  return {
    yes: {
      count: 0,
      guestsCount: 0,
      totalPlayers: 0,
      users: [],
      usersWithMinPlayers: [],
    },
    no: {
      count: 0,
      guestsCount: 0,
      totalPlayers: 0,
      users: [],
      usersWithMinPlayers: [],
    },
  };
}

/**
 * Computes VoteSummary directly from Vote rows so client & server always stay
 * consistent without needing a duplicate SQL aggregation query.
 */
export function buildVoteSummary(votes: Vote[]): VoteSummary {
  const summary = createEmptySummary();

  for (const vote of votes) {
    if (vote.attendance !== 'yes' && vote.attendance !== 'no') {
      continue;
    }

    const guests = vote.attendance === 'yes' ? Math.max(0, Number(vote.guests) || 0) : 0;
    const minPlayers = isMinPlayers(vote.min_players) ? vote.min_players : 'any';

    const bucket = summary[vote.attendance];
    bucket.count += 1;
    bucket.guestsCount += guests;
    if (vote.attendance === 'yes') {
      bucket.totalPlayers += 1 + guests;
    }
    bucket.users.push(vote.user_name);
    bucket.usersWithMinPlayers.push({
      name: vote.user_name,
      minPlayers,
      guests,
    });
  }

  return summary;
}

/**
 * Determines whether there are enough players to play, accounting for both
 * voters AND their guests as well as each voter's minimum-players requirement.
 */
export function calculateEnoughPlayers(summary: VoteSummary, extraUnconditionalPlayers = 0): boolean {
  return getEffectivePlayerCount(summary, extraUnconditionalPlayers) >= 4;
}

/**
 * Computes how many players would actually play (the largest satisfied cohort).
 */
export function getEffectivePlayerCount(summary: VoteSummary, extraUnconditionalPlayers = 0): number {
  const { totalPlayers, usersWithMinPlayers } = summary.yes;
  let playerCount = totalPlayers + extraUnconditionalPlayers;

  // When a voter drops out, losing their guests can put another minimum out of reach.
  while (playerCount > 0) {
    const eligiblePlayers = usersWithMinPlayers.reduce((sum, user) => {
      if (user.minPlayers !== 'any' && Number(user.minPlayers) > playerCount) return sum;
      return sum + 1 + (user.guests || 0);
    }, extraUnconditionalPlayers);
    if (eligiblePlayers === playerCount) break;
    playerCount = eligiblePlayers;
  }

  return playerCount;
}

export function formatPlayersCzech(count: number): string {
  if (count === 1) return '1 hráč';
  if (count >= 2 && count <= 4) return `${count} hráči`;
  return `${count} hráčů`;
}

export function formatGuestsCzech(count: number): string {
  if (count === 1) return '1 host';
  if (count >= 2 && count <= 4) return `${count} hosté`;
  return `${count} hostů`;
}

export function formatVotersCzech(count: number): string {
  if (count === 1) return '1 hlasující';
  if (count >= 2 && count <= 4) return `${count} hlasující`;
  return `${count} hlasujících`;
}
