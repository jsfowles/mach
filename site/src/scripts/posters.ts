export const posters = (
  [
    {
      name: "Vinyl",
      request:
        "Keep the record and the rainbow. Bend the lettering around them, and add some hot pink.",
    },
    {
      name: "Eye",
      request:
        "I like the eye. Let’s try coral on midnight blue with cream lettering.",
    },
    {
      name: "Signal",
      request: "Can we flip the colors? Navy bolt, cream paper.",
    },
  ] as const
).map((poster, index) => ({
  ...poster,
  label: `${String(index + 1).padStart(2, "0")} / ${poster.name}`,
}));
