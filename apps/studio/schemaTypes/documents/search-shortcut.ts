import { SearchIcon } from "@sanity/icons/Search";
import { defineArrayMember, defineField, defineType } from "sanity";

/**
 * A page that site search shows above stories when someone types one of its
 * keywords: "bracket" finds the bracket builder, "login" the sign-in page.
 * Add one whenever people search for a tool or section and get only stories.
 */
export const searchShortcut = defineType({
  name: "searchShortcut",
  title: "Search shortcut",
  type: "document",
  icon: SearchIcon,
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      description: "What the result says, e.g. FCS Playoff Bracket.",
      validation: (rule) => rule.required().max(60),
    }),
    defineField({
      name: "description",
      title: "Description",
      type: "string",
      description: "One line under the title, e.g. Pick every game, share it.",
      validation: (rule) => rule.max(120),
    }),
    defineField({
      name: "path",
      title: "Path",
      type: "string",
      description: "The page on this site, e.g. /college/football/playoffs.",
      validation: (rule) =>
        rule.required().custom((value) => {
          if (!value) return true;
          if (!value.startsWith("/") || /^\/[/\\]/.test(value))
            return "Use a path on this site that starts with one /.";
          if (/\s/.test(value)) return "Paths can't contain spaces.";
          return true;
        }),
    }),
    defineField({
      name: "keywords",
      title: "Keywords",
      type: "array",
      description:
        "Words people type to find this page. Any one is enough; a search for the start of a keyword ('brack') finds it too.",
      of: [defineArrayMember({ type: "string" })],
      options: { layout: "tags" },
      validation: (rule) => rule.required().min(1),
    }),
  ],
  preview: {
    select: { title: "title", subtitle: "path" },
  },
});
