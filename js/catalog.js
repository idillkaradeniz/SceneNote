// SceneNote starter catalog.
// A small, fixed list of movies used by the recommendations page.
// Each item has the same title / release_year / genre fields as a diary entry.
//
// Order matters:
// - Recommendations are shown in catalog order.
// - When two genres have the same number of high ratings, the genre that
//   appears first in this list wins.

const CATALOG_ITEMS = [
  // Sci-Fi
  { title: "Arrival", release_year: 2016, genre: "Sci-Fi" },
  { title: "Moon", release_year: 2009, genre: "Sci-Fi" },
  { title: "Contact", release_year: 1997, genre: "Sci-Fi" },
  { title: "Gattaca", release_year: 1997, genre: "Sci-Fi" },

  // Drama
  { title: "Whiplash", release_year: 2014, genre: "Drama" },
  { title: "The Shawshank Redemption", release_year: 1994, genre: "Drama" },
  { title: "Moonlight", release_year: 2016, genre: "Drama" },
  { title: "Manchester by the Sea", release_year: 2016, genre: "Drama" },

  // Comedy
  { title: "The Grand Budapest Hotel", release_year: 2014, genre: "Comedy" },
  { title: "Groundhog Day", release_year: 1993, genre: "Comedy" },
  { title: "Little Miss Sunshine", release_year: 2006, genre: "Comedy" },
  { title: "Superbad", release_year: 2007, genre: "Comedy" },

  // Thriller
  { title: "Prisoners", release_year: 2013, genre: "Thriller" },
  { title: "Gone Girl", release_year: 2014, genre: "Thriller" },
  { title: "Zodiac", release_year: 2007, genre: "Thriller" },
  { title: "Nightcrawler", release_year: 2014, genre: "Thriller" },

  // Animation
  { title: "Spirited Away", release_year: 2001, genre: "Animation" },
  { title: "Up", release_year: 2009, genre: "Animation" },
  { title: "Coco", release_year: 2017, genre: "Animation" },
  { title: "WALL-E", release_year: 2008, genre: "Animation" },

  // Horror
  { title: "Get Out", release_year: 2017, genre: "Horror" },
  { title: "Hereditary", release_year: 2018, genre: "Horror" },
  { title: "A Quiet Place", release_year: 2018, genre: "Horror" },
  { title: "The Shining", release_year: 1980, genre: "Horror" },

  // Romance
  { title: "Before Sunrise", release_year: 1995, genre: "Romance" },
  { title: "Pride & Prejudice", release_year: 2005, genre: "Romance" },
  { title: "La La Land", release_year: 2016, genre: "Romance" },
  { title: "Eternal Sunshine of the Spotless Mind", release_year: 2004, genre: "Romance" },

  // Action
  { title: "Mad Max: Fury Road", release_year: 2015, genre: "Action" },
  { title: "The Dark Knight", release_year: 2008, genre: "Action" },
  { title: "John Wick", release_year: 2014, genre: "Action" },
  { title: "Die Hard", release_year: 1988, genre: "Action" },

  // Documentary
  { title: "Free Solo", release_year: 2018, genre: "Documentary" },
  { title: "Jiro Dreams of Sushi", release_year: 2011, genre: "Documentary" },
  { title: "Man on Wire", release_year: 2008, genre: "Documentary" },
  { title: "My Octopus Teacher", release_year: 2020, genre: "Documentary" },
];

export const CATALOG = Object.freeze(CATALOG_ITEMS.map((movie) => Object.freeze(movie)));

// Genres in the order they first appear in the catalog.
// The form's genre <select> should be built from this list so that
// diary entries and catalog movies always use the same spelling.
export const GENRES = Object.freeze([...new Set(CATALOG.map((movie) => movie.genre))]);

// Shown when the user has no entry rated 8 or higher.
// The first three that are not already in the diary are used.
const DEFAULT_PICK_TITLES = [
  "The Shawshank Redemption",
  "Spirited Away",
  "The Grand Budapest Hotel",
  "Mad Max: Fury Road",
  "Get Out",
];

export const DEFAULT_PICKS = Object.freeze(
  DEFAULT_PICK_TITLES.map((title) => {
    const movie = CATALOG.find((item) => item.title === title);
    if (!movie) {
      throw new Error(`Default pick "${title}" is missing from the catalog.`);
    }
    return movie;
  })
);

export function isValidGenre(genre) {
  return GENRES.includes(genre);
}

// Identity used to decide whether a movie is already in the diary:
// trimmed, lower-case title plus release year.
// "  arrival " (2016) and "Arrival" (2016) are the same movie;
// "Arrival" (2016) and "Arrival" (1990) are not.
export function movieKey(title, releaseYear) {
  return `${String(title).trim().toLowerCase()}|${Number(releaseYear)}`;
}

export function getCatalogByGenre(genre) {
  return CATALOG.filter((movie) => movie.genre === genre);
}
